import * as T from "three";
import { batch, block, enamel, lathe, part, ring, rod, sphere, tau, texture, tube, type Point } from "@/simulation/rendering/geometry";
import { profiles, radiusAt, stems, type Profile, type Receptacle } from "@/simulation/rendering/profiles";
import type { Studio } from "@/simulation/rendering/studio";
import type { ToolId } from "@/simulation/rendering/types";

function sculpt(mesh: T.Mesh, offset: (phi: number, y: number) => number) {
    const geo = mesh.geometry;
    const p = geo.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
            z = p.getZ(i);
        const r = Math.hypot(x, z);
        if (r < 0.6) continue;
        const scale = 1 + offset(Math.atan2(x, z), p.getY(i)) / r;
        p.setXYZ(i, x * scale, p.getY(i), z * scale);
    }
    p.needsUpdate = true;
    geo.computeVertexNormals();
}

function stem(profile: Profile, foot: number, material: T.Material, group: T.Group) {
    const [y, r] = profile[0]!;
    const mid = y * 0.53,
        width = y < 6 ? 0.58 : 0.295;
    lathe(group, material, [
        [0.085, 0],
        [0.085, foot - 0.38],
        [0, foot - 0.16],
        [0.015, foot - 0.02],
        [0.09, foot],
        [0.16, foot - 0.06],
        [0.216, foot - 0.32],
        [0.285, foot * 0.48],
        [0.385, 0.94],
        [0.5, 0.66],
        [0.73, width + 0.105],
        [1.25, width],
        [mid, width * 0.94],
        [y - 0.98, width],
        [y - 0.48, width + 0.13],
        [y - 0.27, r * 0.44 + 0.43],
        [y - 0.23, r + 0.028],
        [y - 0.23, 0],
    ]);
    ring(group, material, 0.115, foot - 0.035, 0.055);
}

function handle(group: T.Group, mat: T.Material, profile: Profile, width: number) {
    const top = profile.at(-1)![0] - 0.98;
    const [a, b] = [radiusAt(profile, top), radiusAt(profile, 1.9)];
    const right = Math.max(a, b) + 3.72;
    tube(
        group,
        mat,
        width,
        [
            [a, top, 0],
            [right - 1.24, top + 0.32, 0],
            [right, top - 0.76, 0],
            [right - 0.16, top * 0.51, 0],
            [right - 1.2, 2.47, 0],
            [b, 1.92, 0],
        ],
        38,
        12,
    );
    for (const [x, y] of [
        [a, top],
        [b, 1.92],
    ] as [number, number][]) {
        sphere(group, mat, width * 1.48, x + 0.17, y, 0).scale.x = 0.6;
    }
}

function jiggerBase(group: T.Group, s: Studio) {
    lathe(group, s.steel, [
        [0, 1.98],
        [0.045, 2.06],
        [0.13, 2.07],
        [0.25, 2.02],
        [4.38, 1.018],
        [4.75, 1.017],
        [5.16, 1.07],
        [5.16, 0],
        [4.35, 0],
        [4.33, 0.83],
        [0.08, 1.91],
        [0, 1.98],
    ]);
    for (const [y, r] of [
        [4.42, 1.054],
        [4.62, 1.083],
        [4.85, 1.064],
        [5.06, 1.067],
    ] as [number, number][])
        ring(group, s.brass, y, r, 0.085);
    ring(group, s.nickel, 0.098, 2.03, 0.07);
    for (const y of [6.6, 7.94, 9.5]) {
        ring(group, s.nickel, y, radiusAt(profiles.jigger, y) - 0.016, 0.036);
    }
}

function blenderBase(group: T.Group, s: Studio) {
    lathe(group, s.rubber, [
        [0.1, 0],
        [0.1, 5.05],
        [0.24, 5.42],
        [1.12, 5.39],
        [1.3, 5.23],
        [5.86, 4.63],
        [6.24, 4.05],
        [6.24, 0],
    ]);
    ring(group, s.steel, 1.33, 5.12, 0.14);
    lathe(group, s.steel, [
        [5.72, 4.68],
        [6, 4.62],
        [6.31, 4.35],
        [6.31, 3.45],
        [7.9, 3.37],
        [8.03, 0],
    ]);
    block(group, s.rubber, [4.9, 2.69, 1.04], [0, 3.63, 4.65], 0.46);
    rod(group, s.nickel, 1, [0, 3.58, 5.13], [0, 3.58, 5.78], 0.9, 36);
    block(group, s.rubber, [0.102, 0.53, 0.08], [0, 4, 5.8]);
    for (const x of [-1.8, 1.8]) sphere(group, s.brass, 0.292, x, 3.56, 5.11);
    for (let i = 0; i < 4; i++) {
        block(group, s.nickel, [0.69, 0.12, 4.79], [0, 8.08, 0]).rotation.set(0.16, (Math.PI * i) / 4, 0);
    }
    rod(group, s.steel, 0.67, [0, 7.98, 0], [0, 8.89, 0], 0.48);
    handle(
        group,
        s.rubber,
        [
            [1.8, 3.5],
            [2, 3.5],
            [14.8, 5.83],
        ],
        0.59,
    );
    for (const child of group.children.slice(-3)) child.position.y += 8;
}

function tikiPattern(group: T.Group, s: Studio, profile: Profile) {
    const glaze = enamel("#35746b", 0.24);
    const edge = enamel("#16413e", 0.27);
    for (let i = 0; i < 12; i++) {
        const phi = (i * tau) / 12;
        const surface = (y: number, a: number, extra = 0): Point => {
            const r = radiusAt(profile, y) + 0.54 + extra;
            return [Math.sin(a) * r, y, Math.cos(a) * r];
        };
        tube(group, glaze, 0.135, [surface(13.5, phi - 0.26), surface(12.46, phi), surface(13.5, phi + 0.26)], 12);
        tube(group, glaze, 0.146, [surface(1.8, phi - 0.26), surface(2.96, phi), surface(1.8, phi + 0.26)], 12);
        const r = radiusAt(profile, 7.5) + 0.53;
        if (i > 2 && i < 10) rod(group, edge, 0.21, [Math.sin(phi) * r, 3.7, Math.cos(phi) * r], [Math.sin(phi) * (r + 0.25), 11.7, Math.cos(phi) * (r + 0.25)]);
    }
    for (const sign of [-1, 1]) {
        const z = radiusAt(profile, 9) + 0.19;
        sphere(group, edge, 1, 1.34 * sign, 8.82, z).scale.set(1.1, 0.64, 0.46);
        tube(
            group,
            glaze,
            0.282,
            [
                [0.17 * sign, 9.48, z + 0.44],
                [1.6 * sign, 10.41, z + 0.21],
                [2.71 * sign, 10.5, z - 0.54],
            ],
            21,
        );
        tube(
            group,
            glaze,
            0.23,
            [
                [0.49 * sign, 8.54, z + 0.47],
                [1.55 * sign, 8.13, z + 0.14],
                [2.47 * sign, 9.04, z - 0.31],
            ],
            22,
        );
    }
    const x = radiusAt(profile, 7) + 0.63;
    sphere(group, glaze, 0.68, 0, 7.96, x).scale.set(0.76, 2.05, 0.8);
    tube(
        group,
        edge,
        0.37,
        [
            [-2.29, 5.76, x - 0.65],
            [0, 6, x],
            [2.29, 5.76, x - 0.65],
        ],
        28,
    );
    tube(
        group,
        glaze,
        0.27,
        [
            [-2.28, 5.45, x - 0.63],
            [0, 4.86, x],
            [2.28, 5.45, x - 0.63],
        ],
        28,
    );
    for (const y of [1.34, 3.51, 11.88, 13.92]) ring(group, glaze, y, radiusAt(profile, y) + 0.52, 0.16);
    ring(group, s.brass, 14.41, radiusAt(profile, 14.41) + 0.59, 0.063);
}

function cutPattern(group: T.Group, s: Studio, profile: Profile, rows: number, height: number) {
    const count = 17;
    for (let i = 0; i < count; i++)
        for (const sign of [-1, 1]) {
            const points: Point[] = [];
            for (let j = 0; j <= rows; j++) {
                const phi = (tau * (i + sign * j * 0.5)) / count;
                const y = 1.95 + (j * height) / rows;
                const r = radiusAt(profile, y) + 0.263;
                points.push([Math.sin(phi) * r, y, Math.cos(phi) * r]);
            }
            tube(group, s.heavy, 0.069, points, rows * 3, 7);
        }
}

export function vessel(id: Receptacle, s: Studio) {
    const group = new T.Group(),
        p = profiles[id];
    const [start, base] = p[0]!,
        [top, rim] = p.at(-1)!;
    const isStem = stems.has(id);
    const thickness =
        id === "coconut"
            ? 0.86
            : id === "tiki"
              ? 0.51
              : id === "blender"
                ? 0.34
                : isStem
                  ? 0.109
                  : id === "shaker" || id === "jigger" || id === "julep-cup"
                    ? 0.106
                    : id === "copper-mug"
                      ? 0.14
                      : 0.235;
    const mat =
        id === "copper-mug"
            ? s.copper
            : id === "tiki"
              ? enamel("#174f48", 0.27)
              : id === "coconut"
                ? coconut()
                : id === "shaker" || id === "jigger" || id === "julep-cup"
                  ? s.steel
                  : s.glass;
    const outside: Profile = p.map(([y, r]) => [y, r + thickness]);
    const bottom: Profile = [];
    if (isStem) {
        const foot = id === "hurricane" ? 3.64 : id === "flute" ? 3.28 : 3.61;
        stem(p, foot, s.heavy, group);
        bottom.push([start - 0.268, 0], [start - 0.268, base * 0.72], [start - 0.19, base]);
    } else if (id === "jigger") {
        jiggerBase(group, s);
        bottom.push([start - 0.21, 0], [start - 0.21, 1.047], [start + 0.074, 1.061]);
    } else if (id === "blender") {
        blenderBase(group, s);
        bottom.push([start - 0.19, 0], [start - 0.19, 3.31]);
    } else {
        const w = id === "coconut" ? 2.76 : Math.max(base + thickness, p[1]![1] + thickness - 0.2);
        bottom.push([0.1, 0], [0.1, w * 0.69], [0, w - 0.21], [0.04, w - 0.08], [0.12, w], [Math.max(0.16, start * 0.7), w + 0.032]);
        if (mat === s.glass) ring(group, s.heavy, 0.212, w - 0.07, 0.128);
    }
    if (!isStem) outside.shift();
    const lip: Profile = [
        [top + thickness * 0.24, rim + thickness * 0.76],
        [top + thickness * 0.28, rim + thickness * 0.36],
    ];
    const shell = lathe(group, mat, [...bottom, ...outside, ...lip, ...p.slice().reverse(), [start, 0]], id === "coconut" ? 144 : 72);
    if (id === "coconut") {
        sculpt(shell, (phi, y) => Math.sin(phi * 15 - y * 0.19) * 0.042 + 0.053 * Math.sin(phi * 47 + y * 0.18));
        ring(group, enamel("#e9ca98"), top - 0.06, rim + 0.38, 0.418);
    } else if (id === "tiki") tikiPattern(group, s, p);
    else if (id === "copper-mug") {
        handle(group, s.brass, p, 0.355);
        ring(group, s.copper, top, rim + 0.054, 0.122);
        ring(group, s.copper, 0.164, base + 0.46, 0.108);
        sculpt(shell, (phi, y) => 0.059 * Math.sin(28 * phi + y * 5.9) * Math.cos(31 * phi - y * 4.3));
    } else if (id === "julep-cup") {
        ring(group, s.nickel, 0.3, base + 0.54, 0.189);
        ring(group, s.nickel, 0.62, base + 0.43, 0.093);
        for (let i = 0; i < 64; i++) sphere(group, s.nickel, 0.146, Math.cos((i * tau) / 64) * (rim + 0.11), top - 0.12, Math.sin((i * tau) / 64) * (rim + 0.11), 8);
    } else if (id === "glass-mug") handle(group, s.heavy, p, 0.53);
    else if (id === "mixing") {
        cutPattern(group, s, p, 4, 6.4);
        sculpt(shell, (phi, y) => (y > top - 1.7 ? 0.77 * Math.exp(-(((phi + 1.51) / 0.19) ** 2)) : 0));
    } else if (id === "punch-bowl") {
        cutPattern(group, s, p, 4, 7.23);
        ring(group, s.heavy, 0.31, 6.71, 0.257);
        ring(group, s.heavy, top - 0.52, rim + 0.25, 0.094);
        ring(group, s.heavy, top - 0.84, rim + 0.23, 0.066);
    } else if (id === "rocks") cutPattern(group, s, p, 2, 2.64);
    else if (id === "double-rocks" || id === "absinthe" || id === "shot") {
        sculpt(shell, (phi, y) => (y < top * 0.65 ? 0.075 * Math.cos(18 * phi) : 0));
    } else if (id === "blender") {
        for (let i = 0; i < 7; i++) {
            const y = 11 + i * 1.71,
                r = radiusAt(p, y) + 0.37;
            const w = i % 2 ? 0.48 : 1.13;
            rod(group, s.rubber, 0.048, [-w, y, r], [w, y, r], 0.048, 6);
        }
    }
    if (id !== "coconut" && id !== "mixing") ring(group, mat === s.glass ? s.heavy : mat, top, rim + thickness * 0.53, isStem ? 0.073 : 0.089, 96);
    if (id === "shaker") {
        ring(group, s.nickel, 0.28, base + 0.09, 0.193);
        ring(group, s.nickel, top - 0.11, rim + 0.082, 0.107);
    }
    return batch(group);
}

function coconut() {
    const map = texture(768, 384, (ctx) => {
        const base = ctx.createLinearGradient(0, 0, 0, 384);
        base.addColorStop(0, "#5e3019");
        base.addColorStop(0.4, "#925230");
        base.addColorStop(0.57, "#7c4223");
        base.addColorStop(1, "#472212");
        ctx.fillStyle = base;
        ctx.fillRect(0, 0, 768, 384);
        for (let i = 0; i < 7900; i++) {
            const x = ((i * 0.784117) % 1) * 818 - 25,
                y = ((i * 0.59773) % 1) * 440 - 55,
                d = 4 + (i % 62);
            const bend = 9 * Math.sin(x * 0.031 + y * 0.012);
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x + bend, y + d * 0.47, x + bend + 3 * Math.sin(i * 11), y + d);
            ctx.lineWidth = 0.62 + (i % 3) * 0.43;
            ctx.strokeStyle = i % 4 ? "#210a0559" : "#ffcf8743";
            ctx.stroke();
        }
    });
    return new T.MeshStandardMaterial({ map, roughness: 0.81 });
}

export function cap(id: ToolId, s: Studio) {
    const group = new T.Group();
    const y = profiles.shaker.at(-1)![0];
    if (id === "blender") {
        lathe(group, s.rubber, [
            [0, 0],
            [0, 6.45],
            [0.18, 6.53],
            [0.91, 6.51],
            [1.19, 5.76],
            [1.34, 1.95],
            [1.45, 1.7],
            [1.5, 0],
        ]);
        lathe(group, s.steel, [
            [1.29, 1.95],
            [2.08, 1.97],
            [2.27, 1.82],
            [2.27, 0],
        ]);
        group.position.y = profiles.blender.at(-1)![0];
    } else if (id === "cobbler") {
        lathe(group, s.steel, [
            [-0.3, 4.45],
            [0.25, 4.52],
            [1.19, 4.51],
            [2.06, 4.39],
            [2.78, 4.1],
            [3.47, 3.71],
            [4.06, 3.2],
            [4.38, 2.73],
            [4.4, 2.51],
            [5.23, 2.4],
            [5.34, 0],
        ]);
        lathe(group, s.nickel, [
            [4.57, 2.48],
            [4.91, 2.58],
            [7.57, 2.4],
            [7.89, 2.11],
            [8, 0],
        ]);
        ring(group, s.brass, 4.82, 2.54, 0.074);
        ring(group, s.nickel, 0.12, 4.49, 0.107);
        group.position.y = y;
    } else if (id === "french") {
        lathe(group, s.steel, [
            [-0.29, 4.45],
            [0.43, 4.54],
            [2.68, 4.35],
            [4.28, 4.1],
            [5.19, 3.88],
            [6.1, 3.5],
            [6.92, 2.96],
            [7.64, 2.25],
            [8.03, 1.65],
            [8.31, 0.91],
            [8.4, 0],
        ]);
        ring(group, s.nickel, 0.103, 4.52, 0.104);
        group.position.y = y;
    } else {
        lathe(group, s.steel, [
            [-1.4, 4.06],
            [-1.32, 4.23],
            [11.63, 3.06],
            [12.04, 2.99],
            [12.22, 2.76],
            [12.22, 0],
            [11.98, 0],
            [11.98, 2.61],
            [11.74, 2.85],
            [-1.28, 4.04],
            [-1.4, 4.06],
        ]);
        ring(group, s.nickel, -1.32, 4.12, 0.096);
        ring(group, s.nickel, 11.88, 2.99, 0.13);
        group.position.y = y;
        group.rotation.z = -0.088;
    }
    return batch(group);
}
