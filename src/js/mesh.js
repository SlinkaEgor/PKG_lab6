function gearProfile(seed) {
    let state = seed >>> 0;
    function random() {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    }
    function integer(min, max) {
        return min + Math.floor(random() * (max - min + 1));
    }
    random();
    const teeth = integer(5, 8);
    const sides = integer(3, 6);
    const inner = integer(55, 75);
    const hole = Math.floor(inner * (0.4 + random() * 0.14));
    const dx = integer(5, 10) * (random() < 0.5 ? -1 : 1);
    const dy = integer(-7, 7);
    const height = integer(40, 80);
    const twist = integer(15, 45);
    const taper = integer(75, 95) / 100;
    const outer = [];
    const bore = [];
    for (let i = 0; i < 2 * teeth; i++) {
        const angle = Math.PI * i / teeth;
        const radius = i % 2 ? inner : 100;
        outer.push([radius * Math.cos(angle), radius * Math.sin(angle)]);
    }
    for (let i = 0; i < sides; i++) {
        const angle = 2 * Math.PI * i / sides;
        bore.push([dx + hole * Math.cos(angle), dy + hole * Math.sin(angle)]);
    }
    return {teeth, sides, inner, hole, dx, dy, height, twist, taper, outer, bore};
}

function letterProfile(detail) {
    const outer = [];
    const count = 12 + detail * 2;
    for (let i = 0; i <= count; i++) {
        const angle = rad(42 + 276 * i / count);
        outer.push([88 * Math.cos(angle), 100 * Math.sin(angle)]);
    }
    for (let i = count; i >= 0; i--) {
        const angle = rad(42 + 276 * i / count);
        outer.push([51 * Math.cos(angle), 65 * Math.sin(angle)]);
    }
    return {outer, bore: [], height: 42, twist: 0, taper: 1};
}

function triangulate(profile) {
    const {outer, bore} = profile;
    const points = outer.concat(bore);
    const polygon = outer.map((_, i) => i);
    if (bore.length) {
        const start = outer.length;
        const bridge = bore.map((_, i) => start + (bore.length - i) % bore.length);
        polygon.splice(1, 0, ...bridge, start, 0);
    }
    function side(i, j, k) {
        const [x, y] = points[i];
        const [u, v] = points[j];
        const [a, b] = points[k];
        return (u - x) * (b - y) - (v - y) * (a - x);
    }
    const result = [];
    while (polygon.length > 3) {
        const size = polygon.length;
        const ear = polygon.findIndex((b, i) => {
            const a = polygon[(i + size - 1) % size];
            const c = polygon[(i + 1) % size];
            if (side(a, b, c) <= 1e-8) return false;
            const occupied = polygon.some(p => p !== a && p !== b && p !== c &&
                side(a, b, p) >= -1e-8 && side(b, c, p) >= -1e-8 && side(c, a, p) >= -1e-8);
            if (occupied) return false;
            result.push([a, b, c]);
            return true;
        });
        if (ear < 0) throw new Error('Не удалось разбить торец на треугольники.');
        polygon.splice(ear, 1);
    }
    result.push(polygon);
    return result;
}

function buildMesh(profile, segments) {
    const {outer, bore, height, twist, taper} = profile;
    const section = outer.concat(bore);
    const size = section.length;
    const vertices = [];
    const triangles = [];
    for (let layer = 0; layer <= segments; layer++) {
        const t = layer / segments;
        const angle = rad(t * twist);
        const k = 1 + t * (taper - 1);
        const c = k * Math.cos(angle);
        const s = k * Math.sin(angle);
        for (const [x, y] of section) {
            vertices.push([x * c - y * s, x * s + y * c, t * height, 1]);
        }
    }
    const end = size * segments;
    for (const [a, b, c] of triangulate(profile)) {
        triangles.push([c,b,a], [a+end,b+end,c+end]);
    }
    function walls(start, count, reverse) {
        for (let layer = 0; layer < segments; layer++) {
            const offset = layer * size + start;
            for (let i = 0; i < count; i++) {
                const a = offset + i;
                const b = offset + (i + 1) % count;
                const c = b + size;
                const d = a + size;
                if (reverse) triangles.push([a,d,b], [b,d,c]);
                else triangles.push([a,b,d], [b,c,d]);
            }
        }
    }
    walls(0, outer.length, false);
    walls(outer.length, bore.length, true);
    const usage = new Map();
    for (const face of triangles) {
        for (let i = 0; i < 3; i++) {
            const a = face[i];
            const b = face[(i + 1) % 3];
            const key = Math.min(a,b) * vertices.length + Math.max(a,b);
            if (!usage.has(key)) usage.set(key, {pair:[a,b], count:0, balance:0});
            const edge = usage.get(key);
            edge.count++;
            edge.balance += a < b ? 1 : -1;
        }
    }
    const edges = Array.from(usage.values(), edge => edge.pair);
    const euler = vertices.length - edges.length + triangles.length;
    const closed = Array.from(usage.values()).every(edge => edge.count === 2 && edge.balance === 0);
    return {vertices, triangles, edges, euler, valid:closed && euler === (bore.length ? 0 : 2)};
}

function transformMesh(mesh, matrix, mirrored, light) {
    const points = mesh.vertices.map(p => Mat.apply(matrix, p));
    const sum = points.reduce(Vec.add, [0,0,0]);
    const center = Vec.scale(sum, 1 / points.length);
    let area = 0;
    const faces = mesh.triangles.map(([a,b,c]) => {
        if (mirrored) [b,c] = [c,b];
        const normal = Vec.cross(Vec.sub(points[b], points[a]), Vec.sub(points[c], points[a]));
        const length = Vec.length(normal);
        area += length / 2;
        const unit = Vec.scale(normal, 1 / length);
        const diffuse = Math.max(0, Vec.dot(unit, light));
        return {a, b, c, unit, diffuse};
    });
    return {points, faces, center, area, edges:mesh.edges};
}
