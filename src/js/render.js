const axisColors = ['#e86b68', '#28ad85', '#6599f6'];
const axisNames = ['X','Y','Z'];
const basis = [[1,0,0],[0,1,0],[0,0,1]];
const planes = [[0,1],[0,2],[1,2]];

function drawLine(ctx, a, b, color, width = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
}

function rasterTriangle(buffer, a, b, c, brightness) {
    const {width, height, depth, pixels} = buffer;
    const minX = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5));
    const maxX = Math.min(width - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5));
    const minY = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5));
    const maxY = Math.min(height - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5));
    const bx = b[0] - a[0], by = b[1] - a[1];
    const cx = c[0] - a[0], cy = c[1] - a[1];
    const det = bx * cy - by * cx;
    if (Math.abs(det) < 1e-10) return;
    const red = 22 + brightness * 65;
    const green = 62 + brightness * 138;
    const blue = 121 + brightness * 134;
    for (let y = minY; y <= maxY; y++) {
        const dy = y + 0.5 - a[1];
        for (let x = minX; x <= maxX; x++) {
            const dx = x + 0.5 - a[0];
            const u = (dx * cy - dy * cx) / det;
            const v = (dy * bx - dx * by) / det;
            if (u < -1e-8 || v < -1e-8 || u + v > 1.00000001) continue;
            const z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]);
            const i = y * width + x;
            if (z < -1 || z > 1 || z >= depth[i]) continue;
            depth[i] = z;
            pixels[4*i] = red;
            pixels[4*i+1] = green;
            pixels[4*i+2] = blue;
            pixels[4*i+3] = 255;
        }
    }
}

function orthographic(points, axes, w, h) {
    const [i, j] = axes;
    const view = Vec.cross(basis[i], basis[j]);
    const xs = points.map(p => p[i]);
    const ys = points.map(p => p[j]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const y0 = Math.min(...ys), y1 = Math.max(...ys);
    const scale = 0.78 * Math.min(w / (x1 - x0), h / (y1 - y0));
    const ox = w / 2 - scale * (x0 + x1) / 2;
    const oy = h / 2 + scale * (y0 + y1) / 2;
    const far = Math.max(...points.map(p => Math.abs(Vec.dot(p, view)))) + 1;
    const project = p => [ox + scale * p[i], oy - scale * p[j], -Vec.dot(p, view) / far];
    return {project, view, ox, oy, scale, axes};
}

function perspective(scene, camera, w, h) {
    const {yaw, pitch, zoom, fov, target, radius} = camera;
    const direction = [Math.cos(pitch) * Math.sin(yaw), -Math.cos(pitch) * Math.cos(yaw), Math.sin(pitch)];
    const aspect = w / h;
    const half = Math.atan(Math.tan(rad(22)) * Math.min(1, aspect));
    const extent = Math.max(...scene.points.map(p => Vec.length(Vec.sub(p, target))));
    const distance = Math.max(extent * 1.08, radius * 1.1 / Math.sin(half) / zoom);
    const eye = Vec.add(target, Vec.scale(direction, distance));
    const view = Mat.lookAt(eye, target, [0,0,1]);
    const projection = Mat.perspective(fov, aspect, distance * 0.01, distance + 10 * extent);
    const pv = Mat.multiply(projection, view);
    function project(point) {
        const [x,y,z,q] = Mat.apply(pv, [...point.slice(0,3), 1]);
        if (q <= 0) return null;
        return [(x / q + 1) * w / 2, (1 - y / q) * h / 2, z / q];
    }
    return {project, eye, view, radius};
}

function drawGrid(ctx, frame, w, h, grid) {
    const {scale, ox, oy, axes} = frame;
    const unit = Math.pow(10, Math.floor(Math.log10(30 / scale)));
    const step = [1,2,5,10].find(n => n * unit * scale >= 22) * unit;
    const gap = step * scale;
    if (grid) {
        for (let x = ox % gap; x < w; x += gap) drawLine(ctx,[x,0],[x,h],'#e1e8f1');
        for (let y = oy % gap; y < h; y += gap) drawLine(ctx,[0,y],[w,y],'#e1e8f1');
    }
    const x = Math.max(12, Math.min(w-16, ox));
    const y = Math.max(12, Math.min(h-15, oy));
    const [i,j] = axes;
    drawLine(ctx,[0,y],[w-5,y],axisColors[i]);
    drawLine(ctx,[x,h],[x,5],axisColors[j]);
    ctx.font = 'bold 12px Segoe UI, sans-serif';
    ctx.fillStyle = axisColors[i];
    ctx.fillText(axisNames[i], w-16, y < 21 ? y+14 : y-5);
    ctx.fillStyle = axisColors[j];
    ctx.fillText(axisNames[j], x > w-30 ? x-16 : x+6, 15);
    ctx.font = '11px Segoe UI, sans-serif';
    ctx.fillStyle = '#50647f';
    ctx.fillText(step.toLocaleString('ru-RU') + ' ед.', 10, h-9);
    drawLine(ctx,[10,h-24],[10+gap,h-24],'#647992',1.5);
    for (const pos of [10,10+gap]) drawLine(ctx,[pos,h-27],[pos,h-21],'#647992');
}

function drawCompass(ctx, view, h) {
    ctx.font = 'bold 12px Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    const center = [49,h-48];
    basis.forEach((v,i) => {
        const [dx,dy] = Mat.apply(view,[...v,0]);
        const end = [center[0]+28*dx,center[1]-28*dy];
        drawLine(ctx,center,end,axisColors[i],2);
        ctx.fillStyle = axisColors[i];
        ctx.fillText(axisNames[i],center[0]+40*dx,center[1]-40*dy+4);
    });
    ctx.textAlign = 'left';
}

function drawAxis(ctx, frame, settings, center) {
    const {p1,p2} = settings;
    const direction = Vec.unit(Vec.sub(p2,p1));
    const foot = Vec.add(p1,Vec.scale(direction,Vec.dot(Vec.sub(center,p1),direction)));
    const span = Math.max(frame.radius * 1.65, Vec.length(Vec.sub(foot,p1)), Vec.length(Vec.sub(foot,p2)));
    const line = [foot,foot].map((p,i) => Vec.add(p,Vec.scale(direction,i ? span : -span)));
    const near = Vec.length(Vec.sub(frame.eye,center)) * 0.01;
    const distance = line.map(p => -Mat.apply(frame.view,[...p,1])[2]);
    for (let i = 0; i < 2; i++) {
        if (distance[i] < near && distance[1-i] > near) {
            const t = (near - distance[i]) / (distance[1-i] - distance[i]);
            line[i] = Vec.add(line[i], Vec.scale(Vec.sub(line[1-i],line[i]),t));
        }
    }
    const projected = line.map(frame.project);
    if (projected.every(Boolean)) {
        ctx.setLineDash([6,5]);
        drawLine(ctx,projected[0],projected[1],'#ffbd64',1.6);
        ctx.setLineDash([]);
    }
    ctx.font = 'bold 12px Segoe UI, sans-serif';
    [p1,p2].forEach((p,i) => {
        const pos = frame.project(p);
        if (!pos) return;
        const [x,y] = pos;
        ctx.fillStyle = '#ffbd64';
        ctx.beginPath();
        ctx.arc(x,y,3.8,0,Math.PI*2);
        ctx.fill();
        ctx.strokeStyle = '#15243c';
        ctx.lineWidth = 3;
        const labelX = x > ctx.canvas.clientWidth - 26 ? x - 23 : x + 7;
        ctx.strokeText(i ? 'P₂' : 'P₁',labelX,y-6);
        ctx.fillText(i ? 'P₂' : 'P₁',labelX,y-6);
    });
}

class Viewport {
    constructor(canvas, axes) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.surface = document.createElement('canvas');
        this.axes = axes;
    }

    resize(ratio) {
        const {canvas,surface} = this;
        const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
        const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
        if (this.buffer && canvas.width === width && canvas.height === height) return;
        canvas.width = surface.width = width;
        canvas.height = surface.height = height;
        this.image = new ImageData(width, height);
        this.buffer = {width, height, pixels:this.image.data, depth:new Float32Array(width*height)};
    }

    render(scene, settings, camera, ratio) {
        const {ctx, axes, buffer, surface} = this;
        const w = buffer.width / ratio, h = buffer.height / ratio;
        ctx.setTransform(ratio,0,0,ratio,0,0);
        ctx.clearRect(0,0,w,h);
        const frame = axes ? orthographic(scene.points,axes,w,h) : perspective(scene,camera,w,h);
        if (axes) drawGrid(ctx,frame,w,h,settings.grid);
        else if (settings.grid) {
            for (let i = -10; i <= 10; i++) {
                const d = frame.radius / 4;
                for (const row of [true,false]) {
                    const ends = [-10,10].map(j => frame.project(Vec.add(camera.target,
                        [(row ? i : j)*d,(row ? j : i)*d,-0.65*frame.radius])));
                    if (ends.every(Boolean)) drawLine(ctx,ends[0],ends[1],'rgba(154,188,234,.13)');
                }
            }
        }
        const screen = scene.points.map(frame.project);
        if (settings.mode !== 'wire') {
            buffer.depth.fill(Infinity);
            buffer.pixels.fill(0);
            const scaled = screen.map(([x,y,z]) => [x*ratio,y*ratio,z]);
            for (const {a,b,c,unit,diffuse} of scene.faces) {
                const view = axes ? frame.view : Vec.sub(frame.eye,scene.points[a]);
                if (Vec.dot(unit,view) <= 0) continue;
                rasterTriangle(buffer, scaled[a], scaled[b], scaled[c], diffuse);
            }
            surface.getContext('2d').putImageData(this.image,0,0);
            ctx.drawImage(surface,0,0,w,h);
        } else {
            ctx.beginPath();
            for (const [a,b] of scene.edges) {
                ctx.moveTo(screen[a][0],screen[a][1]);
                ctx.lineTo(screen[b][0],screen[b][1]);
            }
            ctx.lineWidth = 0.85;
            ctx.strokeStyle = axes ? '#1d579c' : '#93d2ff';
            ctx.stroke();
        }
        if (!axes) {
            if (settings.showAxis) drawAxis(ctx,frame,settings,camera.target);
            drawCompass(ctx,frame.view,h);
        }
    }
}
