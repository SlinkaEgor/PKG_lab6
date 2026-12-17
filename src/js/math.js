const Vec = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    scale: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0]
    ],
    length: a => Math.hypot(a[0], a[1], a[2]),
    unit(a) {
        const length = this.length(a);
        if (!length) throw new Error('Вектор направления имеет нулевую длину.');
        return this.scale(a, 1 / length);
    }
};

const rad = degrees => degrees * Math.PI / 180;

const Mat = {
    multiply(a, b) {
        return a.map(row => row.map((_, col) =>
            row.reduce((sum, value, i) => sum + value * b[i][col], 0)
        ));
    },
    apply(matrix, point) {
        return matrix.map(row => row[0] * point[0] + row[1] * point[1] +
            row[2] * point[2] + row[3] * point[3]);
    },
    translate([x, y, z]) {
        return [[1,0,0,x], [0,1,0,y], [0,0,1,z], [0,0,0,1]];
    },
    scale([x, y, z]) {
        return [[x,0,0,0], [0,y,0,0], [0,0,z,0], [0,0,0,1]];
    },
    rotate([x, y, z], degrees) {
        const c = Math.cos(rad(degrees));
        const s = Math.sin(rad(degrees));
        const t = 1 - c;
        return [
            [c+t*x*x, t*x*y-s*z, t*x*z+s*y, 0],
            [t*y*x+s*z, c+t*y*y, t*y*z-s*x, 0],
            [t*z*x-s*y, t*z*y+s*x, c+t*z*z, 0],
            [0,0,0,1]
        ];
    },
    chain(...matrices) {
        return matrices.reduce((a, b) => this.multiply(a, b));
    },
    model({shift, scale, angles, p1, p2, turn, order}) {
        const axis = Vec.unit(Vec.sub(p2, p1));
        const around = this.chain(this.translate(p1), this.rotate(axis, turn),
            this.translate(Vec.scale(p1, -1)));
        const rotation = this.chain(this.rotate([0,0,1], angles[2]),
            this.rotate([0,1,0], angles[1]), this.rotate([1,0,0], angles[0]));
        const move = this.translate(shift);
        const middle = order === 'RT' ? this.multiply(move, rotation) : this.multiply(rotation, move);
        return this.chain(around, middle, this.scale(scale));
    },
    lookAt(eye, target, up) {
        const back = Vec.unit(Vec.sub(eye, target));
        const right = Vec.unit(Vec.cross(up, back));
        const vertical = Vec.cross(back, right);
        const rows = [right, vertical, back].map(v => [...v, -Vec.dot(v, eye)]);
        return [...rows, [0,0,0,1]];
    },
    perspective(fov, aspect, near, far) {
        const f = 1 / Math.tan(rad(fov) / 2);
        return [[f/aspect,0,0,0], [0,f,0,0],
            [0,0,(far+near)/(near-far),2*far*near/(near-far)], [0,0,-1,0]];
    }
};
