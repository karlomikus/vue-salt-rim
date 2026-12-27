import * as T from "three";
import { ParametricGeometry } from "three/addons/geometries/ParametricGeometry.js";
import { batch, block, enamel, halfPi, lathe, part, ring, rod, sphere, tau, tube, type Point } from "@/simulation/rendering/geometry";
import { cap, vessel } from "@/simulation/rendering/glassware";
import { profiles, type Receptacle } from "@/simulation/rendering/profiles";
import type { Studio } from "@/simulation/rendering/studio";
import type { GlassId, ToolId } from "@/simulation/rendering/types";

export const strainers = new Set<ToolId>(["julep", "hawthorne", "fine"]);

function handle(group: T.Group, s: Studio, r: number) {
    const h = r + 9.6;
    block(group, s.steel, [9.98, 0.22, 1.12], [r + 4.53, 0, 0], 0.098);
    ring(group, s.nickel, 0, 0.49, 0.153, 24).position.x = h;
    for (const z of [-0.41, 0.41]) {
        rod(group, s.nickel, 0.047, [r + 0.11, 0.104, z], [h - 0.69, 0.104, z]);
    }
}

function strainer(id: ToolId, s: Studio, group: T.Group) {
    const r = id === "fine" ? 3.56 : id === "hawthorne" ? 3.54 : 3.65;
    handle(group, s, r);
    ring(group, s.nickel, 0, r, 0.098);
    if (id === "fine") {
        for (const sign of [-1, 1])
            for (let i = -11; i <= 11; i++) {
                const points: Point[] = [];
                const z = (i * r) / 12,
                    a = Math.sqrt(r * r - z * z);
                for (let j = -6; j <= 6; j++) {
                    const x = a * Math.sin((j * Math.PI) / 12);
                    const y = -Math.sqrt(Math.max(0, r * r - z * z - x * x)) * 0.863;
                    points.push(sign < 0 ? [x, y, z] : [z, y, x]);
                }
                tube(group, s.steel, 0.024, points, 16, 4);
            }
        tube(group, s.nickel, 0.085, [
            [-r, 0, -0.77],
            [-r - 1.11, 0.03, -0.67],
            [-r - 1.47, 0.07, 0],
            [-r - 1.11, 0.03, 0.67],
            [-r, 0, 0.77],
        ]);
        return;
    }
    const plate = new T.Shape();
    plate.absarc(0, 0, r, 0, tau, false);
    const hawthorne = id === "hawthorne";
    for (let i = 0; i < (hawthorne ? 3 : 5); i++) {
        const count = i === 0 ? 1 : 7 * i;
        for (let j = 0; j < count; j++) {
            const phi = (tau * j) / count;
            const hole = new T.Path();
            hole.absarc(i * 0.74 * Math.cos(phi), i * 0.74 * Math.sin(phi), hawthorne ? 0.281 : 0.206, 0, tau, true);
            plate.holes.push(hole);
        }
    }
    const geo = new T.ExtrudeGeometry(plate, { depth: 0.096, bevelEnabled: false, curveSegments: 6 });
    geo.rotateX(-halfPi);
    if (!hawthorne) {
        const p = geo.getAttribute("position");
        for (let i = 0; i < p.count; i++) {
            const a = (p.getX(i) ** 2 + p.getZ(i) ** 2) / (r * r);
            p.setY(i, p.getY(i) - 1.61 * (1 - a));
        }
        geo.computeVertexNormals();
        group.scale.z = 0.78;
    } else {
        const coil: Point[] = [];
        const turns = 54;
        for (let i = 0; i <= turns * 9; i++) {
            const phi = 0.53 + (i / (turns * 9)) * (tau - 1.06);
            const theta = (i * tau) / 9;
            const radius = r + 0.14 + 0.46 * Math.cos(theta);
            coil.push([radius * Math.cos(phi), -0.39 + 0.46 * Math.sin(theta), radius * Math.sin(phi)]);
        }
        tube(group, s.nickel, 0.073, coil, turns * 10, 6);
        for (const z of [-1, 1]) block(group, s.steel, [1.43, 0.14, 1.59], [-1.09, 0, 3.96 * z]);
        tube(group, s.steel, 0.146, [
            [2.49, 0, -0.55],
            [1.97, 0.82, -0.55],
            [1.95, 1.18, 0],
            [1.97, 0.82, 0.55],
            [2.49, 0, 0.55],
        ]);
    }
    part(group, s.steel, geo);
}

function spoon(group: T.Group, s: Studio) {
    const bowl = part(group, s.nickel, new T.SphereGeometry(1, 24, 14, Math.PI, Math.PI));
    bowl.scale.set(1.11, 1.89, 0.44);
    bowl.position.y = 1.89;
    const brushed = s.steel.clone();
    brushed.side = T.BackSide;
    const inside = part(group, brushed, new T.SphereGeometry(1, 24, 14, Math.PI, Math.PI));
    inside.scale.set(1.08, 1.83, 0.42);
    inside.position.y = 1.89;
    const twist: Point[] = [];
    for (let i = 0; i <= 164; i++) twist.push([0.128 * Math.sin((tau * i) / 10), 3.63 + i * 0.134, 0.128 * Math.cos((tau * i) / 10)]);
    rod(group, s.steel, 0.113, [0, 3.68, 0], [0, 26.6, 0]);
    tube(group, s.nickel, 0.087, twist, 300, 6);
    lathe(
        group,
        s.brass,
        [
            [25.38, 0.172],
            [26.53, 0.26],
            [27.83, 0.52],
            [28.18, 0.44],
            [28.49, 0.24],
            [28.6, 0],
        ],
        24,
    );
}

function press(group: T.Group, s: Studio) {
    const mat = enamel("#daad35", 0.23, 0.26);
    const bowl = part(group, mat, new T.SphereGeometry(3.64, 32, 12, 0, tau, halfPi, halfPi));
    bowl.scale.y = 0.72;
    const liner = s.steel.clone();
    liner.side = T.BackSide;
    const inside = part(group, liner, new T.SphereGeometry(3.33, 32, 12, 0, tau, halfPi, halfPi));
    inside.scale.y = 0.705;
    for (let i = 0; i <= 10; i++) {
        const r = i ? 1.26 : 0;
        sphere(group, s.rubber, 0.176, r * Math.cos((i * tau) / 10), i ? -2.17 : -2.348, r * Math.sin((i * tau) / 10), 10).scale.y = 0.38;
    }
    ring(group, mat, 0, 3.51, 0.26);
    rod(group, s.nickel, 0.31, [-3.56, 0.24, -1.46], [-3.56, 0.24, 1.46]);
    for (const side of [-1, 1]) {
        block(group, mat, [1.16, 1.71, 0.49], [-3.4, 0.02, side * 1.012], 0.21);
        sphere(group, s.steel, 0.35, -3.56, 0.24, 1.46 * side);
    }
    block(group, mat, [13.51, 0.89, 1.99], [9.77, -0.31, 0], 0.36);
    const lever = new T.Group();
    lever.name = "press-hinge";
    group.add(lever);
    lever.position.set(-3.63, 0.46, 0);
    lever.rotation.z = 0.323;
    block(lever, mat, [19.86, 0.84, 1.82], [9.84, 0, 0], 0.41);
    sphere(lever, mat, 3.19, 3.59, 0, 0).scale.y = 0.54;
    ring(lever, mat, -0.18, 3.04, 0.23).position.x = 3.59;
    batch(lever);
    const fruit = part(group, enamel("#eac947", 0.51), new T.SphereGeometry(2.64, 32, 12, 0, tau, 0, halfPi), 0, -1.53);
    fruit.name = "fruit";
    fruit.visible = false;
}

export function posePress(model: T.Group, color: string | undefined, lift: number, pressure: number) {
    const fruit = model.getObjectByName("fruit")! as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>;
    const hinge = model.getObjectByName("press-hinge")!;
    hinge.rotation.z = 0.323 + 0.19 * lift - 0.446 * pressure;
    fruit.visible = !!color && lift > 0.1;
    if (color) {
        fruit.material.color.set(color);
        fruit.scale.set(1 + 0.075 * pressure, 0.96 - 0.58 * pressure, 1 + 0.075 * pressure);
    }
}

function scoop(group: T.Group, s: Studio) {
    const material = s.steel.clone();
    material.side = T.DoubleSide;
    const bowl = (u: number, v: number, p: T.Vector3) => {
        const phi = (u - 0.5) * Math.PI;
        const width = 1 - 0.087 * v - 0.905 * Math.max(0, (v - 0.71) / 0.29) ** 2;
        return p.set(3.81 * Math.sin(phi) * width, 0.14 + 12.73 * v + (0.31 + v) * Math.cos(phi), -2.64 * Math.cos(phi) * width);
    };
    part(group, material, new ParametricGeometry(bowl, 30, 34));
    const point = new T.Vector3();
    const points: Point[] = [];
    for (let i = 0; i <= 32; i++) points.push(bowl(i / 32, 0, point).toArray());
    tube(group, s.nickel, 0.098, points, 36);
    for (const edge of [0, 1]) {
        const side: Point[] = [];
        for (let i = 0; i <= 34; i++) side.push(bowl(edge, i / 34, point).toArray());
        tube(group, s.nickel, 0.111, side, 42);
    }
    rod(group, s.steel, 0.93, [0, 12.09, -0.16], [0, 22.57, 0], 0.747);
    ring(group, s.nickel, 12.94, 0.92, 0.128);
    sphere(group, s.nickel, 0.738, 0, 22.57, 0);
}

function blade(id: ToolId, s: Studio, group: T.Group) {
    const handle = id === "ice-knife" ? s.wood : s.rubber;
    lathe(
        group,
        handle,
        [
            [0, 0],
            [0.12, 0.91],
            [0.42, 1.11],
            [6.58, 0.96],
            [8.16, 1.02],
            [8.34, 0.82],
            [8.41, 0],
        ],
        24,
    );
    ring(group, s.brass, 0.46, 1.09, 0.062);
    ring(group, s.nickel, 8.22, 0.92, 0.111);
    for (const y of [1.12, 1.47, 1.82]) ring(group, handle, y, 1.07, 0.076);
    if (id === "peeler") {
        for (const sign of [-1, 1])
            tube(group, s.steel, 0.28, [
                [0.46 * sign, 8.26, 0],
                [1.05 * sign, 9.76, 0],
                [2.91 * sign, 11.75, 0],
                [3.22 * sign, 13.62, 0],
            ]);
        block(group, s.nickel, [6.64, 0.43, 0.14], [0, 13.42, 0], 0.051);
        block(group, s.steel, [6.42, 0.71, 0.13], [0, 12.56, 0], 0.04);
    } else if (id === "zester") {
        block(group, s.steel, [3.45, 13, 0.36], [0, 14.85, 0], 0.13);
        for (let i = 0; i < 15; i++)
            for (let j = -1; j <= 1; j++) {
                const hole = sphere(group, s.rubber, 0.234, j * 0.88, 9.14 + i * 0.78, 0.172, 8);
                hole.scale.y = 0.74;
                block(group, s.nickel, [0.56, 0.12, 0.29], [j * 0.88, 9.31 + i * 0.78, 0.19], 0.036);
            }
    } else if (id === "channel-knife") {
        const shape = new T.Shape();
        shape.moveTo(-0.73, 8.24);
        shape.lineTo(-1.21, 11.61);
        shape.quadraticCurveTo(0, 12.18, 1.21, 11.61);
        shape.lineTo(0.73, 8.24);
        shape.closePath();
        const slot = new T.Path();
        slot.absellipse(0, 10.65, 0.68, 0.77, 0, tau, false);
        shape.holes.push(slot);
        part(group, s.steel, new T.ExtrudeGeometry(shape, { depth: 0.14, bevelThickness: 0.067, bevelSize: 0.058, bevelSegments: 2 }));
        tube(group, s.nickel, 0.123, [
            [-0.66, 10.81, 0.04],
            [-0.34, 11.06, 0.73],
            [0, 11.23, 0.91],
            [0.34, 11.06, 0.73],
            [0.66, 10.81, 0.04],
        ]);
    } else if (id === "ice-pick" || id === "chipper") {
        const n = id === "chipper" ? 1 : 0;
        if (n) block(group, s.steel, [3.88, 0.82, 0.84], [0, 8.51, 0]);
        for (let i = -n; i <= n; i++) rod(group, s.nickel, 0.247, [i * 1.46, 8.49, 0], [i * 1.65, 18.6, 0.08], 0.009);
    } else {
        const wide = id === "ice-knife";
        const shape = new T.Shape();
        shape.moveTo(-0.66, 8.23);
        shape.lineTo(wide ? -2.71 : -0.86, 8.85);
        shape.lineTo(wide ? -2.71 : -0.86, wide ? 20.14 : 17.13);
        shape.quadraticCurveTo(-1.53, wide ? 21.31 : 19.41, wide ? 1.97 : 1.42, wide ? 21.86 : 20.59);
        shape.lineTo(1.27, 8.89);
        shape.lineTo(0.76, 8.24);
        shape.closePath();
        part(group, s.steel, new T.ExtrudeGeometry(shape, { depth: 0.125, bevelSegments: 3, bevelThickness: 0.07, bevelSize: 0.081 })).position.z = -0.062;
        rod(group, s.nickel, 0.052, [1.23, 8.87, 0.116], [wide ? 1.94 : 1.42, wide ? 21.77 : 20.52, 0.13]);
        const line = wide ? -2.71 : -0.86,
            edge = wide ? 20.14 : 17.13;
        const taper = wide ? 0.58 : 0.31;
        const front = new T.Shape();
        front.moveTo(line, 8.86);
        front.lineTo(line, edge);
        front.quadraticCurveTo(-1.53, wide ? 21.31 : 19.41, wide ? 1.97 : 1.42, wide ? 21.86 : 20.59);
        front.quadraticCurveTo(-1.53 + taper, wide ? 21.27 : 19.31, line + taper, edge);
        front.lineTo(line + taper, 8.86);
        front.closePath();
        part(group, s.nickel, new T.ShapeGeometry(front), 0, 0, 0.135);
    }
}

export function utensil(id: ToolId, s: Studio) {
    if (id === "jigger" || id === "mixing") return vessel(id, s);
    if (id === "blender" || id === "cobbler" || id === "boston" || id === "french") {
        const group = vessel(id === "blender" ? "blender" : "shaker", s);
        group.add(cap(id, s));
        return group;
    }
    const group = new T.Group();
    if (strainers.has(id)) strainer(id, s, group);
    else if (id === "spoon") spoon(group, s);
    else if (id === "press") press(group, s);
    else if (id === "muddler") {
        lathe(group, s.wood, [
            [0, 0],
            [0.24, 1.79],
            [0.56, 1.86],
            [2.86, 1.61],
            [6.28, 1.23],
            [12.57, 0.96],
            [16.42, 1.32],
            [18.88, 1.54],
            [19.68, 1.5],
            [20.14, 1.18],
            [20.29, 0],
        ]);
        for (let i = 0; i < 3; i++) ring(group, s.brass, 2.56 + 0.39 * i, 1.66 - i * 0.044, 0.051);
        for (let i = 0; i < 8; i++) rod(group, s.wood, 0.115, [-1.1, 0.143, (i - 3.5) * 0.31], [1.1, 0.143, (i - 3.5) * 0.31]);
    } else if (id === "tweezers") {
        block(group, s.steel, [0.91, 6.19, 0.38], [0, 16.71, 0], 0.169);
        for (let i = -1; i <= 1; i += 2) {
            const shaft = tube(
                group,
                s.nickel,
                0.136,
                [
                    [i * 0.49, 0.03, 0],
                    [i * 0.71, 4.96, 0],
                    [i * 0.67, 10.1, 0],
                    [i * 0.273, 14.16, 0],
                ],
                26,
            );
            shaft.scale.z = 1.85;
            for (let j = 0; j < 14; j++) block(group, s.steel, [0.186, 0.083, 0.65], [0.662 * i, 9.81 + j * 0.19, 0], 0.016);
        }
    } else if (id === "tongs") {
        const top = part(group, s.steel, new T.TorusGeometry(1.42, 0.173, 8, 24, Math.PI), 0, 15);
        top.scale.z = 2.6;
        for (const k of [-1, 1]) {
            const arm = tube(
                group,
                s.steel,
                0.196,
                [
                    [k * 2.29, 0.24, 0],
                    [k * 2.83, 3.31, 0],
                    [k * 1.43, 14.99, 0],
                ],
                18,
            );
            arm.scale.z = 2.91;
            for (let t = -1; t <= 1; t++) rod(group, s.nickel, 0.083, [k * 2.29, 0.37, t * 0.42], [k * 1.97, 0, t * 0.48], 0.039);
        }
    } else if (id === "scoop") scoop(group, s);
    else if (id === "pick") {
        rod(group, s.nickel, 0.022, [0, 0, 0], [0, 11.88, 0], 0.133);
        sphere(group, s.brass, 0.5, 0, 12.03, 0);
    } else if (id === "atomizer") {
        lathe(group, s.heavy, [
            [0, 0],
            [0, 1.45],
            [0.4, 1.73],
            [7.16, 1.73],
            [7.53, 1.27],
            [7.66, 0.85],
            [8.04, 0.85],
        ]);
        lathe(group, s.brass, [
            [7.67, 1.01],
            [8.87, 1.01],
            [8.98, 0.41],
            [9.35, 0.41],
            [9.42, 0.78],
            [10.72, 0.78],
            [10.72, 0],
        ]);
        rod(group, s.steel, 0.127, [0, 0.29, 0], [0, 8.82, 0]);
        sphere(group, s.rubber, 0.241, 0, 10.17, 0.69);
    } else if (id === "smoker") {
        lathe(group, s.wood, [
            [0, 0],
            [0, 6.21],
            [0.12, 6.33],
            [1.31, 6.33],
            [1.53, 6.11],
            [1.63, 3.51],
            [1.94, 3.17],
            [3.96, 3.11],
            [4.16, 2.9],
            [4.16, 2.11],
            [2.08, 2.11],
            [2.08, 0],
        ]);
        ring(group, s.brass, 4.08, 2.13, 0.156);
        for (let i = -4; i <= 4; i++) {
            const end = Math.sqrt(2.1 ** 2 - i ** 2 * 0.47 ** 2);
            rod(group, s.steel, 0.036, [-end, 2.19, i * 0.47], [end, 2.19, i * 0.47]);
            rod(group, s.steel, 0.036, [i * 0.47, 2.19, -end], [i * 0.47, 2.19, end]);
        }
    } else blade(id, s, group);
    return batch(group);
}

export function exhibit(id: GlassId | ToolId, s: Studio) {
    if (id in profiles && id !== "blender") return vessel(id as Receptacle, s);
    return utensil(id as ToolId, s);
}
