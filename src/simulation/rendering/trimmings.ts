import * as T from "three";
import { ParametricGeometry } from "three/addons/geometries/ParametricGeometry.js";
import { enamel, lathe, part, ring, rod, sphere, tau, texture } from "@/simulation/rendering/geometry";
import type { Studio } from "@/simulation/rendering/studio";

// A pineapple wedge retains its curved outer rind. Thin slices of apple
// share the same sector, but fan out about the end caught in the peel.
export function wedge(g: T.Group, apple: boolean) {
    const radius = apple ? 3.82 : 4.96;
    const angle = apple ? 0.4 : 0.568;
    const flesh = enamel(apple ? "#f7eabd" : "#fcd052", 0.34);
    const rind = enamel(apple ? "#ae2634" : "#987127", 0.51);
    const points = enamel(apple ? "#f6ca7c" : "#ced256", 0.61);
    for (let i = 0; i < (apple ? 3 : 1); i++) {
        const slice = new T.Group();
        const outline = new T.Shape();
        outline.moveTo(0, 0);
        outline.absarc(0, 0, radius, Math.PI / 2 - angle, Math.PI / 2 + angle, false);
        outline.lineTo(0, 0);
        const depth = apple ? 0.24 : 0.95;
        const cut = new T.ExtrudeGeometry(outline, { depth, bevelThickness: 0.042, bevelSize: 0.05, bevelSegments: 3 });
        part(slice, flesh, cut, 0, 0, -depth / 2);
        const skin = new ParametricGeometry(
            (u, v, p) => {
                const a = angle * (u * 2 - 1);
                const r = radius + 0.079 + (apple ? 0 : 0.021 * Math.cos(u * 42) * Math.cos(v * 17));
                p.set(Math.sin(a) * r, Math.cos(a) * r, (v - 0.5) * (depth + 0.084));
            },
            48,
            10,
        );
        rind.side = T.DoubleSide;
        part(slice, rind, skin);
        for (let j = 0; j < (apple ? 14 : 23); j++) {
            const a = angle * (((j + 0.5) / (apple ? 14 : 23)) * 2 - 1);
            const point = sphere(
                slice,
                points,
                apple ? 0.024 : 0.14,
                Math.sin(a) * (radius + 0.096),
                Math.cos(a) * (radius + 0.096),
                apple ? 0.04 * Math.sin(j) : ((j % 3) - 1) * 0.31,
                7,
            );
            point.scale.y = apple ? 0.8 : 1.28;
            point.rotation.z = -a;
        }
        if (apple) {
            part(slice, rind, new T.RingGeometry(radius - 0.14, radius + 0.05, 28, 1, Math.PI / 2 - angle, angle * 2), 0, 0, depth * 0.5 + 0.044);
        } else {
            for (let j = -7; j <= 7; j++) {
                const a = j * 0.074;
                const r1 = radius * (0.36 + 0.13 * Math.sin(j * 41));
                rod(
                    slice,
                    points,
                    0.009,
                    [Math.sin(a) * r1, Math.cos(a) * r1, depth * 0.5 + 0.045],
                    [Math.sin(a) * radius * 0.93, Math.cos(a) * radius * 0.93, depth * 0.5 + 0.045],
                    0.025,
                    4,
                );
            }
        }
        slice.rotation.z = apple ? 0.36 * (i - 1) : -0.21;
        slice.position.set(0, apple ? -1.1 - i * 0.14 : -1.3, apple ? (i - 1) * 0.36 : 0);
        g.add(slice);
    }
}

export function cucumber(g: T.Group) {
    const skin = enamel("#244c1e", 0.4);
    const map = texture(256, 256, (ctx) => {
        const fade = ctx.createRadialGradient(128, 128, 14, 128, 128, 126);
        fade.addColorStop(0, "#e7ebb5");
        fade.addColorStop(0.74, "#d4e598");
        fade.addColorStop(0.97, "#8faf4c");
        fade.addColorStop(1, "#456a2d");
        ctx.fillStyle = fade;
        ctx.fillRect(0, 0, 256, 256);
        ctx.translate(128, 128);
        for (let j = 0; j < 3; j++) {
            ctx.rotate(tau / 3);
            ctx.fillStyle = "#b3ce68";
            ctx.beginPath();
            ctx.ellipse(0, -43, 29, 45, 0, 0, tau);
            ctx.fill();
            for (const side of [-1, 1])
                for (let i = 0; i < 5; i++) {
                    ctx.fillStyle = "#f7f7c5";
                    ctx.beginPath();
                    ctx.ellipse(side * (8 + 6 * Math.sin(i * 0.8)), -22 - i * 11, 4.1, 10.8, side * 0.78, 0, tau);
                    ctx.fill();
                }
        }
    });
    rod(g, skin, 2.06, [0, 0, -0.23], [0, 0, 0.23], 2.06, 48);
    const inside = new T.MeshStandardMaterial({ map, roughness: 0.26 });
    for (const face of [-1, 1]) part(g, inside, new T.CircleGeometry(1.94, 48), 0, 0, face * 0.234).rotation.y = face < 0 ? Math.PI : 0;
}

export function rosemary(g: T.Group) {
    const wood = enamel("#706137", 0.65);
    const needles = [enamel("#3a6a34"), enamel("#71945c"), enamel("#354c22")];
    rod(g, wood, 0.09, [0, -4, 0], [0, 5.78, 0], 0.028, 8);
    for (let j = 0; j < 75; j++) {
        const phi = j * 2.4;
        const y = -1.76 + j * 0.1;
        const size = (1 - 0.58 * Math.pow(j / 75, 4)) * (1 + 0.18 * Math.cos(j * 74));
        const blade = sphere(g, needles[j % 3]!, 0.1, 0.415 * Math.cos(phi) * size, y, 0.415 * Math.sin(phi) * size, 7);
        blade.scale.set(0.79, 9.95 * size, 0.38);
        blade.rotation.set(0.44 * Math.sin(phi), 0, -0.44 * Math.cos(phi));
    }
}

export function cinnamon(g: T.Group) {
    // A scroll of bark with open ends and lengthwise grain.
    const bark = enamel("#884124", 0.73);
    const rim = enamel("#c8773c", 0.88);
    bark.side = rim.side = T.DoubleSide;
    const shape = (u: number, v: number, n: number, p: T.Vector3) => {
        const a = u * 10.84;
        const r = 0.094 + 0.385 * u + 0.047 * n + 0.015 * Math.sin(17 * a + v * 4);
        p.set(r * Math.cos(a), -5 + v * 8.97 + 0.034 * Math.sin(a * 13.7), r * Math.sin(a));
    };
    for (const side of [0, 1]) {
        part(g, bark, new ParametricGeometry((u, v, p) => shape(u, v, side, p), 123, 10));
        part(g, rim, new ParametricGeometry((u, v, p) => shape(u, side, v, p), 123, 1));
    }
    part(g, rim, new ParametricGeometry((u, v, p) => shape(1, u, v, p), 10, 1));
}

export function dashContainer(g: T.Group, s: Studio, powder: boolean) {
    const vessel = enamel(powder ? "#86431f" : "#52271b", 0.24);
    lathe(g, vessel, [
        [-2.23, 0],
        [-2.23, 1.02],
        [-2, 1.17],
        [0.24, 1.17],
        [0.6, 1.09],
        [0.95, powder ? 1.09 : 0.38],
        [1.31, powder ? 1.09 : 0.38],
        [1.31, 0],
    ]);
    ring(g, s.brass, -1.88, 1.16, 0.06);
    ring(g, s.brass, 0.26, 1.16, 0.06);
    if (powder) {
        rod(g, s.brass, 1.105, [0, 1.28, 0], [0, 1.56, 0], 1.1, 30);
        const holes = enamel("#251308");
        for (let i = 0; i < 9; i++) sphere(g, holes, 0.12, Math.sin((tau * i) / 9) * 0.71, 1.54, Math.cos((tau * i) / 9) * 0.71, 7).scale.y = 0.54;
    } else {
        rod(g, s.brass, 0.46, [0, 1.1, 0], [0, 1.62, 0]);
        rod(g, s.nickel, 0.23, [0, 1.62, 0], [0, 2.51, 0], 0.115);
        rod(g, enamel("#f5dda7"), 1.19, [0, -1.56, 0], [0, -0.08, 0]);
    }
}

// Local radius is one. The vessel resizes this patch to its actual liquid
// surface on each pour, including Martini and other tapered glasses.
export function dust(g: T.Group, powder: boolean) {
    const material = new T.MeshBasicMaterial({ color: powder ? "#6a341b" : "#ac4a1d", transparent: true, opacity: powder ? 0.77 : 0.83, depthWrite: false });
    const shape = powder ? new T.IcosahedronGeometry(1) : new T.SphereGeometry(1, 16, 8);
    const pieces = new T.InstancedMesh(shape, material, powder ? 280 : 3);
    const tmp = new T.Object3D();
    for (let i = 0; i < pieces.count; i++) {
        const d = powder ? 0.78 * ((i * 0.6180339) % 1) ** 0.69 : 0.34;
        const phi = powder ? i * 58.37 : (tau * i) / 3 + 0.6;
        tmp.position.set(d * Math.cos(phi), 0, d * Math.sin(phi));
        const r = powder ? 0.006 + 0.016 * Math.cos(i) ** 2 : 0.102;
        tmp.scale.set(r, powder ? 0.009 : 0.012, r * (powder ? 1.29 : 0.87));
        tmp.rotation.y = phi;
        tmp.updateMatrix();
        pieces.setMatrixAt(i, tmp.matrix);
    }
    pieces.renderOrder = 25;
    g.add(pieces);
}
