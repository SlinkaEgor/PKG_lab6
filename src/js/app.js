const byId = id => document.getElementById(id);
const mainView = new Viewport(byId('perspective'));
const projections = Array.from(document.querySelectorAll('.projections canvas'),
    (canvas, index) => new Viewport(canvas, planes[index]));
const camera = {};
const defaults = {
    shift:[0,0,0], scale:[1,1,1], angles:[0,0,0],
    p1:[-95,-36,-12], p2:[88,45,65], light:[0.5,-0.65,1]
};
let model = 'gear';
let mode = 'solid';
let seed = 7;
let mesh;
let scene;
let settings;
let frameId;
let redrawAll = false;
let drag = null;

function addFields(parent, id, label) {
    const group = document.createElement('div');
    group.className = 'triple';
    group.textContent = label;
    const row = document.createElement('div');
    row.className = 'inputs';
    defaults[id].forEach((value,i) => {
        const field = document.createElement('label');
        const axis = document.createElement('span');
        axis.textContent = axisNames[i];
        const input = document.createElement('input');
        input.type = 'number';
        input.step = id === 'scale' || id === 'light' ? '0.1' : '1';
        input.id = id + i;
        input.value = value;
        input.setAttribute('aria-label', label + ' ' + axisNames[i]);
        field.append(axis,input);
        row.append(field);
    });
    group.append(row);
    byId(parent).append(group);
}

function vector(id) {
    return defaults[id].map((_,i) => byId(id + i).valueAsNumber);
}

function resetFields(ids) {
    for (const id of ids) {
        defaults[id].forEach((v,i) => byId(id + i).value = v);
    }
}

function generate() {
    const detail = Number(byId('detail').value);
    const gear = model === 'gear';
    const p = gear ? gearProfile(seed) : letterProfile(detail);
    mesh = buildMesh(p, gear ? detail : 1);
    camera.target = [0,0,p.height / 2];
    camera.radius = Math.max(...mesh.vertices.map(p => Vec.length(Vec.sub(p,camera.target))));
    byId('levels').value = detail;
    byId('generation').hidden = !gear;
    const labels = gear ? [
        'Seed ' + seed, 'Зубья ' + p.teeth, 'Углы отверстия ' + p.sides,
        'Радиусы 100 / ' + p.inner, 'Радиус отверстия ' + p.hole,
        'Смещение (' + p.dx + ', ' + p.dy + ')', 'Высота ' + p.height,
        'Закрутка ' + p.twist + '°', 'Сужение ' + format(p.taper)
    ] : ['Буква «С»', 'Толщина ' + p.height, 'Сегменты дуги ' + (12 + detail * 2)];
    byId('params').replaceChildren(...labels.map(label => {
        const span = document.createElement('span');
        span.textContent = label;
        return span;
    }));
    byId('vertices').textContent = mesh.vertices.length;
    byId('edges').textContent = mesh.edges.length;
    byId('faces').textContent = mesh.triangles.length;
    byId('check').textContent = mesh.euler + (mesh.valid ? ' ✓' : ' ✕');
    byId('check').classList.toggle('invalid',!mesh.valid);
    update();
}

function format(n) {
    return (Math.abs(n) < 0.005 ? 0 : n).toLocaleString('ru-RU',{maximumFractionDigits:2});
}

function readSettings() {
    const values = {};
    for (const key of Object.keys(defaults)) values[key] = vector(key);
    values.turn = byId('turn').valueAsNumber;
    if (!Object.values(values).flat().every(Number.isFinite)) {
        throw new Error('Заполните все координаты и углы.');
    }
    if (values.scale.some(x => Math.abs(x) < 0.001 || Math.abs(x) > 100)) {
        throw new Error('Модуль масштаба должен быть от 0,001 до 100.');
    }
    if ([...values.p1,...values.p2,...values.shift,...values.angles,...values.light,values.turn]
        .some(x => Math.abs(x) > 100000)) throw new Error('Допустимы значения от −100 000 до 100 000.');
    if (Vec.length(Vec.sub(values.p1,values.p2)) < 1e-8) throw new Error('Точки оси должны различаться.');
    if (Vec.length(values.light) < 1e-8) throw new Error('Укажите ненулевое направление света.');
    values.order = byId('order').value;
    return values;
}

function update() {
    try {
        settings = readSettings();
        byId('error').textContent = '';
    } catch (error) {
        byId('error').textContent = error.message;
        if (!settings) return;
    }
    settings.mode = mode;
    settings.grid = byId('grid').checked;
    settings.showAxis = byId('showAxis').checked;
    const matrix = Mat.model(settings);
    const mirrored = settings.scale.reduce((a,b) => a*b) < 0;
    scene = transformMesh(mesh,matrix,mirrored,Vec.unit(settings.light));
    byId('matrix').replaceChildren(...matrix.flat().map(n => {
        const cell = document.createElement('span');
        cell.textContent = Math.abs(n) < 1e-10 ? '0' : String(Number(n.toPrecision(5)));
        if (cell.textContent.length > 7) cell.textContent = n.toExponential(2);
        cell.title = String(n);
        return cell;
    }));
    byId('center').textContent = scene.center.map(format).join(' · ');
    byId('area').textContent = format(scene.area);
    requestDraw(true);
}

function requestDraw(all = false) {
    redrawAll ||= all;
    if (frameId) return;
    frameId = requestAnimationFrame(() => {
        frameId = null;
        const ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio));
        const views = redrawAll ? [mainView,...projections] : [mainView];
        for (const view of views) {
            view.resize(ratio);
            view.render(scene,settings,camera,ratio);
        }
        redrawAll = false;
        byId('zoom').value = Math.round(camera.zoom * 100) + '%';
    });
}

function resetCamera() {
    Object.assign(camera,{yaw:rad(26), pitch:rad(49), zoom:1, fov:44});
    if (scene) {
        camera.target = scene.center;
        camera.radius = Math.max(...scene.points.map(p => Vec.length(Vec.sub(p,camera.target))));
    }
    byId('fov').value = 44;
    byId('degrees').value = '44°';
    requestDraw();
}

function orbit(x,y) {
    camera.yaw -= x;
    camera.pitch = Math.max(-1.56,Math.min(1.56,camera.pitch + y));
    requestDraw();
}

function zoom(factor) {
    camera.zoom = Math.max(0.35,Math.min(2.5,camera.zoom * factor));
    requestDraw();
}

function expand() {
    const expanded = byId('mainView').classList.toggle('large');
    byId('expand').setAttribute('aria-pressed',expanded);
    byId('expand').setAttribute('aria-label',expanded ? 'Свернуть перспективу' : 'Развернуть перспективу');
    requestDraw();
}

addFields('transform','shift','Перенос');
addFields('transform','scale','Масштаб');
addFields('transform','angles','Поворот, °');
addFields('axisFields','p1','Точка P₁');
addFields('axisFields','p2','Точка P₂');
addFields('lightFields','light','Направление на источник');

for (const kind of ['model','mode']) {
    const buttons = document.querySelectorAll('[data-' + kind + ']');
    for (const button of buttons) {
        button.onclick = () => {
            for (const item of buttons) item.setAttribute('aria-pressed',item === button);
            if (kind === 'model') {
                model = button.dataset.model;
                generate();
            } else {
                mode = button.dataset.mode;
                update();
            }
        };
    }
}

byId('generation').onsubmit = event => {
    event.preventDefault();
    seed = byId('seed').valueAsNumber;
    generate();
};
byId('detail').oninput = generate;
byId('grid').onchange = update;
byId('showAxis').onchange = update;
document.querySelector('aside').oninput = event => {
    if (event.target.id === 'turnSlider') byId('turn').value = event.target.value;
    if (event.target.id === 'turn') byId('turnSlider').value = event.target.value;
    camera.fov = Number(byId('fov').value);
    byId('degrees').value = camera.fov + '°';
    update();
};
byId('reset').onclick = () => {
    resetFields(['shift','scale','angles','p1','p2']);
    byId('turnSlider').value = byId('turn').value = 0;
    byId('order').value = 'RT';
    generate();
};
byId('resetLight').onclick = () => {
    resetFields(['light']);
    update();
};
byId('home').onclick = resetCamera;
byId('less').onclick = () => zoom(1 / 1.15);
byId('more').onclick = () => zoom(1.15);
byId('expand').onclick = expand;
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && byId('mainView').classList.contains('large')) expand();
});

const canvas = mainView.canvas;
canvas.onpointerdown = event => {
    if (event.button !== 0 || drag) return;
    drag = {x:event.clientX,y:event.clientY,id:event.pointerId};
    canvas.setPointerCapture(event.pointerId);
};
canvas.onpointermove = event => {
    if (!drag || drag.id !== event.pointerId) return;
    orbit((event.clientX - drag.x) * 0.01,(event.clientY - drag.y) * 0.01);
    drag.x = event.clientX;
    drag.y = event.clientY;
};
canvas.onlostpointercapture = () => drag = null;
canvas.addEventListener('wheel',event => {
    event.preventDefault();
    zoom(Math.exp(-Math.sign(event.deltaY) * 0.1));
},{passive:false});
canvas.onkeydown = event => {
    const actions = {
        ArrowLeft:() => orbit(-0.1,0), ArrowRight:() => orbit(0.1,0),
        ArrowUp:() => orbit(0,0.1), ArrowDown:() => orbit(0,-0.1),
        '+':() => zoom(1.1), '-':() => zoom(1/1.1)
    };
    if (Object.hasOwn(actions,event.key)) {
        event.preventDefault();
        actions[event.key]();
    }
};
const observer = new ResizeObserver(() => requestDraw(true));
for (const view of [mainView,...projections]) observer.observe(view.canvas);
resetCamera();
generate();
