import * as T from "three";
import { ParametricGeometry } from "three/addons/geometries/ParametricGeometry.js";
import { batch, enamel, lathe, part, ring, rod, sphere, tau, texture, tube } from "@/simulation/rendering/geometry";
import { crystals } from "@/simulation/rendering/ice";
import { cinnamon, cucumber, dashContainer, dust, rosemary, wedge } from "@/simulation/rendering/trimmings";
import { iceRadius, type Profile } from "@/simulation/rendering/profiles";
import type { Studio } from "@/simulation/rendering/studio";
import type { Bottle, GarnishId, IceKind, VesselView } from "@/simulation/rendering/types";

type Kind = NonNullable<Bottle["kind"]>;
interface Format {
    height: number;
    radius: number;
    shoulder: number;
    neck: number;
    waist: number;
    paper: string;
    ink: string;
}
const formats: Record<Kind, Format> = {
    spirit: { height: 27, radius: 3.83, shoulder: 15.6, neck: 1.35, waist: 1, paper: "#f7e8c7", ink: "#1c413d" },
    liqueur: { height: 22.7, radius: 4.29, shoulder: 11.7, neck: 1.4, waist: 0.98, paper: "#3d1924", ink: "#efd89e" },
    bitters: { height: 15.6, radius: 2.8, shoulder: 8.1, neck: 0.98, waist: 1, paper: "#fff8df", ink: "#782920" },
    juice: { height: 20.37, radius: 3.66, shoulder: 12.8, neck: 2.17, waist: 1, paper: "#e8dbbd", ink: "#4b4622" },
    syrup: { height: 24.8, radius: 3.4, shoulder: 15.91, neck: 1.14, waist: 1, paper: "#f2ce84", ink: "#682a18" },
    soda: { height: 23.73, radius: 3.14, shoulder: 12.53, neck: 1.31, waist: 1, paper: "#174e62", ink: "#faf2d5" },
    tonic: { height: 22.42, radius: 3.02, shoulder: 13.78, neck: 1.29, waist: 1, paper: "#e2cb8c", ink: "#223838" },
    wine: { height: 30.35, radius: 3.96, shoulder: 16.55, neck: 1.33, waist: 1, paper: "#e8dec6", ink: "#35211f" },
    solid: { height: 5.6, radius: 4.22, shoulder: 3.85, neck: 3.67, waist: 1, paper: "#ece0bf", ink: "#4e3824" },
    other: { height: 22.93, radius: 3.57, shoulder: 12.67, neck: 1.5, waist: 1, paper: "#f4e5ce", ink: "#302727" },
};

function label(data: Bottle, f: Format) {
    const map = texture(640, 640, (ctx) => {
        ctx.fillStyle = f.paper;
        ctx.fillRect(0, 0, 640, 640);
        ctx.strokeStyle = f.ink;
        ctx.fillStyle = f.ink;
        ctx.lineWidth = 3;
        ctx.strokeRect(23, 20, 594, 600);
        ctx.lineWidth = 1;
        ctx.strokeRect(30, 27, 580, 586);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "bold 26px Georgia,serif";
        ctx.fillText("B A R   A S S I S T A N T", 320, 77);
        ctx.strokeStyle = "#b58e48";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(320, 189, 54, 0, tau);
        ctx.stroke();
        for (let i = 0; i < 48; i++) {
            const a = (tau * i) / 48,
                b = i % 4 ? 67 : 77;
            ctx.beginPath();
            ctx.moveTo(320 + 59 * Math.cos(a), 189 + 59 * Math.sin(a));
            ctx.lineTo(320 + b * Math.cos(a), 189 + b * Math.sin(a));
            ctx.stroke();
        }
        ctx.font = "italic 75px Georgia,serif";
        ctx.fillText("B", 320, 192);
        ctx.font = 'bold 91px "Songti SC","Microsoft YaHei",Georgia,serif';
        const chars = Array.from(data.name);
        const lines = chars.length <= 9 ? [data.name] : [chars.slice(0, Math.ceil(chars.length / 2)).join(""), chars.slice(Math.ceil(chars.length / 2)).join("")];
        lines.forEach((l, i) => ctx.fillText(l, 320, (lines.length === 1 ? 364 : 326) + i * 89, 495));
        ctx.beginPath();
        ctx.moveTo(132, 478);
        ctx.lineTo(508, 478);
        ctx.stroke();
        ctx.font = "bold 33px Georgia,serif";
        const footer = data.abv == null ? "B A R" : Number(data.abv.toFixed(2)) + " % VOL.";
        ctx.fillText(footer, 320, 541, 440);
    });
    map.anisotropy = 4;
    return new T.MeshStandardMaterial({ map, roughness: 0.71 });
}

export function bottle(s: Studio, data: Bottle) {
    const kind = data.kind ?? "spirit",
        f = formats[kind];
    const group = new T.Group();
    const { height: h, radius: r, shoulder: y, neck: n } = f;
    const solid = kind === "solid";
    const neckStart = solid ? y + 0.61 : kind === "wine" ? y + 6.44 : y + 3.76;
    const p: Profile = [
        [0.73, r * 0.68],
        [0.89, r * 0.92],
        [1.19, r * 0.986],
        [1.48, r],
        [y, r * f.waist],
        [y + 0.27, r * 0.99 * f.waist],
        [y + (neckStart - y) * 0.41, r * 0.85 + n * 0.15],
        [y + (neckStart - y) * 0.89, n * 1.18],
        [neckStart, n],
        [h - 0.73, n],
        [h - 0.55, n * 1.038],
        [h, n * 1.041],
    ];
    const outer: Profile = p.map(([a, b]) => [a, b + 0.14]);
    lathe(group, s.glass, [[0.16, 0], [0.16, r * 0.61], [0.016, r * 0.91], [0.07, r], [0.31, r + 0.12], ...outer.slice(2), [h + 0.04, n], [h - 0.5, n - 0.06]]);
    ring(group, s.heavy, 0.28, r - 0.015, 0.143);
    ring(group, s.heavy, h, n + 0.045, 0.116);
    const labelHeight = solid ? 1.94 : Math.min(y - 2.6, 2.64 * r);
    const arc = solid ? 1.91 : 2.77;
    const center = (y + 1.84) * 0.5;
    part(group, label(data, f), new T.CylinderGeometry(r + 0.177, r + 0.177, labelHeight, 46, 1, true, -arc * 0.5, arc), 0, center);
    for (const q of [-1, 1]) ring(group, s.brass, center + (labelHeight * 0.5 + 0.094) * q, r + 0.142, 0.042);
    if (!solid) {
        lathe(group, s.rubber, [
            [h - 2.62, n + 0.17],
            [h - 2.48, n + 0.2],
            [h - 0.65, n + 0.2],
            [h - 0.58, n + 0.27],
            [h - 0.09, n + 0.25],
            [h - 0.03, n + 0.11],
        ]);
        ring(group, s.brass, h - 2.39, n + 0.17, 0.064);
        ring(group, s.brass, h - 0.58, n + 0.19, 0.068);
        if (kind === "syrup" || kind === "bitters") {
            lathe(group, s.nickel, [
                [h, n + 0.04],
                [h + 0.15, n + 0.08],
                [h + 0.26, n * 0.7],
                [h + 0.52, 0.42],
                [h + 1.56, 0.31],
                [h + 1.71, 0.31],
                [h + 1.71, 0.216],
            ]);
        }
    } else if (plant(data.name)) {
        const item = garnish(s, plant(data.name)!, false);
        item.position.y = 3.8;
        item.rotation.set(-0.73, 0.24, -0.65);
        group.add(item);
    } else {
        const pieces = enamel(data.color);
        for (let i = 0; i < 54; i++) {
            const phi = tau * i * 0.618,
                width = 3.11 * Math.abs(Math.cos(i * 59));
            part(group, pieces, new T.DodecahedronGeometry(0.59 + (i % 4) * 0.067), Math.cos(phi) * width, 1.46 + i * 0.05, Math.sin(phi) * width);
        }
    }
    const mouth = kind === "syrup" || kind === "bitters" ? h + 1.71 : h;
    return { group: batch(group), p, mouth, radius: mouth > h ? 0.31 : n, solid };
}

function citrus(group: T.Group, id: "lemon" | "lime" | "orange" | "grapefruit") {
    const [zest, pulp, shade] =
        id === "grapefruit"
            ? ["#db8b37", "#ffb29e", "#d84c48"]
            : id === "lime"
              ? ["#53842a", "#bacd62", "#819b32"]
              : id === "lemon"
                ? ["#f5bc14", "#f5df77", "#dba23a"]
                : ["#d46513", "#fca63b", "#d7560d"];
    const skin = enamel(zest!, 0.48);
    const r = id === "lime" ? 2.35 : id === "lemon" ? 2.62 : id === "grapefruit" ? 3.36 : 2.91;
    const map = texture(384, 384, (ctx) => {
        ctx.translate(192, 192);
        ctx.fillStyle = zest!;
        ctx.fillRect(-192, -192, 384, 384);
        ctx.fillStyle = "#f4e9be";
        ctx.beginPath();
        ctx.arc(0, 0, 179, 0, tau);
        ctx.fill();
        const gradient = ctx.createRadialGradient(0, 0, 10, 0, 0, 176);
        gradient.addColorStop(0, id === "grapefruit" ? "#ffe2c5" : "#f7dd93");
        gradient.addColorStop(0.28, pulp!);
        gradient.addColorStop(0.88, shade!);
        gradient.addColorStop(1, pulp!);
        let a = 0.086;
        for (let i = 0; i < 10; i++) {
            const b = ((i + 1) * tau) / 10 + 0.086 + 0.05 * Math.sin(i * 7);
            ctx.beginPath();
            ctx.moveTo(13 * Math.cos((a + b) / 2), 13 * Math.sin((a + b) / 2));
            ctx.arc(0, 0, 166 + 2 * Math.sin(i * 81), a + 0.008, b - 0.008);
            ctx.closePath();
            ctx.fillStyle = gradient;
            ctx.fill();
            a = b;
        }
        for (let i = 0; i < 6200; i++) {
            const angle = i * 2.39996,
                dist = Math.sqrt((i * 0.75487) % 1) * 189;
            ctx.fillStyle = i % 4 ? "rgba(255,251,203,.21)" : "rgba(85,39,0,.18)";
            ctx.beginPath();
            ctx.ellipse(dist * Math.cos(angle), dist * Math.sin(angle), dist < 167 ? 2 + Math.abs(Math.sin(i * 17)) * 6 : 1.92, 1.67, angle + 0.42 * Math.sin(i), 0, tau);
            ctx.fill();
        }
    });
    const face = new T.MeshStandardMaterial({ map, roughness: 0.27 });
    rod(group, skin, r, [0, 0, -0.31], [0, 0, 0.31], r, 52);
    for (const side of [-1, 1]) {
        part(group, face, new T.CircleGeometry(r - 0.026, 56), 0, 0, side * 0.316).rotation.y = side < 0 ? Math.PI : 0;
    }
}

function plant(name: string): GarnishId | undefined {
    if (/pineapple|菠萝|凤梨/i.test(name)) return "pineapple";
    if (/grapefruit|葡萄柚|西柚/i.test(name)) return "grapefruit";
    if (/cucumber|黄瓜/i.test(name)) return "cucumber";
    if (/apple|苹果/i.test(name)) return "apple";
    if (/basil|罗勒/i.test(name)) return "basil";
    if (/rosemary|迷迭香/i.test(name)) return "rosemary";
    if (/cinnamon|肉桂/i.test(name)) return "cinnamon";
    return /mint|薄荷/i.test(name)
        ? "mint"
        : /lime|青柠/i.test(name)
          ? "lime"
          : /lemon|柠檬/i.test(name)
            ? "lemon"
            : /orange|橙/i.test(name)
              ? "orange"
              : /cherr|樱桃/i.test(name)
                ? "cherry"
                : /olive|橄榄/i.test(name)
                  ? "olive"
                  : undefined;
}

export function solids(s: Studio, ingredients: NonNullable<VesselView["solids"]>, crushed: boolean, width: number) {
    const group = new T.Group();
    for (const [i, data] of ingredients.entries()) {
        const type = plant(data.name);
        if (type && !crushed) {
            const piece = garnish(s, type, false);
            const size = Math.min(0.62, width * 0.24);
            piece.scale.setScalar(size);
            piece.position.set(0.26 * Math.sin(i * 81), 0.47 + size * 0.53, 0.44 * Math.cos(i * 7));
            piece.rotation.set(-1.24, Math.sin(i * 2.3) * 0.33, i * 2.39);
            group.add(piece);
        } else {
            const material = enamel(data.color, 0.58);
            const count = crushed ? 17 : 5;
            for (let j = 0; j < count; j++) {
                const phi = j * 2.39 + i;
                const r = Math.abs(Math.cos(j * 56 + i)) * width * 0.57;
                const size = crushed ? 0.19 : 0.39;
                part(group, material, new T.DodecahedronGeometry(size), r * Math.cos(phi), size + j * 0.018, r * Math.sin(phi));
            }
        }
    }
    return batch(group);
}

function peel(g: T.Group) {
    const map = texture(512, 64, (ctx) => {
        ctx.fillStyle = "#ec8519";
        ctx.fillRect(0, 0, 512, 64);
        for (let i = 0; i < 1650; i++) {
            ctx.fillStyle = i % 3 ? "#a5360a41" : "#fffcc954";
            ctx.beginPath();
            ctx.arc(((i * 0.618034) % 1) * 512, ((i * 0.29337) % 1) * 64, 0.45 + 0.73 * Math.cos(i * 61) ** 2, 0, tau);
            ctx.fill();
        }
    });
    const rind = new T.MeshStandardMaterial({ map, roughness: 0.37, side: T.DoubleSide });
    const pith = enamel("#ffd894", 0.58);
    pith.side = T.DoubleSide;
    const skin = (u: number, v: number, offset: number, dst: T.Vector3) => {
        const phi = u * 9.68 - 0.9;
        const width = Math.sin(Math.PI * u) ** 0.24;
        const r = 1.12 + 0.21 * Math.sin(phi * 0.72) + 0.17 * (v - 0.5) ** 2 + offset * width * 0.109;
        dst.set(r * Math.cos(phi), u * 4.6 - 2.37 + (v - 0.5) * width + 0.127 * Math.cos(phi), r * Math.sin(phi));
    };
    for (const side of [0, 1]) {
        part(g, side ? rind : pith, new ParametricGeometry((u, v, p) => skin(u, v, side, p), 68, 6));
        part(g, pith, new ParametricGeometry((u, v, p) => skin(u, side, v, p), 68, 1));
    }
}

function herbs(g: T.Group, basil: boolean) {
    const map = texture(192, 320, (ctx) => {
        const gradient = ctx.createLinearGradient(0, 0, 192, 290);
        gradient.addColorStop(0, basil ? "#75ad45" : "#8db63f");
        gradient.addColorStop(0.54, basil ? "#35702f" : "#54892a");
        gradient.addColorStop(1, basil ? "#12421d" : "#225d24");
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 192, 320);
        ctx.strokeStyle = "#cbe878ab";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(96, 320);
        ctx.lineTo(96, 0);
        ctx.stroke();
        for (let i = 1; i <= 9; i++) {
            for (const side of [-1, 1]) {
                const y = 45 + i * 27 + 5 * side;
                ctx.lineWidth = 1.47;
                ctx.beginPath();
                ctx.moveTo(96, y);
                ctx.quadraticCurveTo(96 + side * 45, y - 10, 96 + side * 91, y - 54);
                ctx.stroke();
            }
        }
        for (let i = 0; i < 1600; i++) {
            ctx.fillStyle = i % 2 ? "#d7ed8831" : "#12440c52";
            ctx.fillRect(((i * 0.71833) % 1) * 192, ((i * 0.35166) % 1) * 320, 2, 3);
        }
    });
    const leaf = new T.MeshStandardMaterial({ map, roughness: 0.56, side: T.DoubleSide });
    for (let i = 0; i < (basil ? 4 : 7); i++) {
        const surface = new ParametricGeometry(
            (u, v, p) => {
                const serration = basil ? 1.36 : 0.934 + 0.066 * Math.cos(v * 36 * Math.PI);
                const x = (u * 2 - 1) * Math.sin(v * Math.PI) ** 0.68 * serration;
                const y = v * (basil ? 4.1 : 3.39);
                const z = 0.34 * Math.abs(x) + 0.093 * y * y + 0.041 * Math.sin(y * 11 + Math.abs(x) * 3.75);
                p.set(x, y, z);
            },
            8,
            36,
        );
        const blade = part(g, leaf, surface, 0, -0.63);
        blade.rotation.set(0.2 + (i % 3) * 0.31, i * 0.71, basil ? (i - 1.5) * 0.61 : (i - 3) * 0.38);
        blade.scale.setScalar(0.91 + 0.112 * Math.sin(i * 7));
    }
    rod(g, enamel("#8ba546"), 0.072, [0, -2.16, 0], [0, -0.51, 0]);
}

export function garnish(s: Studio, id: GarnishId, served = true, rim = 4) {
    const g = new T.Group();
    if (id === "lemon" || id === "lime" || id === "orange" || id === "grapefruit") citrus(g, id);
    else if (id === "twist") peel(g);
    else if (id === "mint" || id === "basil") herbs(g, id === "basil");
    else if (id === "apple" || id === "pineapple") wedge(g, id === "apple");
    else if (id === "cucumber") cucumber(g);
    else if (id === "rosemary") rosemary(g);
    else if (id === "cinnamon") cinnamon(g);
    else if (id === "powder" || id === "bitters") {
        if (served) dust(g, id === "powder");
        else dashContainer(g, s, id === "powder");
    } else {
        const cherry = id === "cherry";
        const fruit = enamel(cherry ? "#9f0c1a" : "#85823f", 0.18);
        const berry = sphere(g, fruit, 1.03, 0, 0, 0, 28);
        if (cherry) {
            berry.scale.y = 0.91;
            tube(
                g,
                enamel("#6a4315"),
                0.056,
                [
                    [0.02, 0.7, 0],
                    [0.19, 1.63, 0.12],
                    [0.94, 2.5, 0.18],
                    [1.28, 3.15, 0.29],
                ],
                14,
            );
        } else {
            berry.scale.x = 1.22;
            sphere(g, enamel("#9a2215"), 0.281, 1.127, 0.18, 0.08);
        }
        if (served) {
            const length = rim + 0.98;
            rod(g, s.brass, 0.053, [-length, 0, 0], [length, 0, 0]);
            sphere(g, s.brass, 0.196, length, 0, 0);
        }
    }
    return batch(g);
}

export function saucer(s: Studio, ice?: IceKind, fruit?: GarnishId) {
    const group = new T.Group();
    const r = ice ? 4.81 : 4.42;
    lathe(group, enamel("#203b37", 0.22), [
        [0.08, 0],
        [0.08, r * 0.68],
        [0.29, r * 0.88],
        [1.29, r],
        [1.48, r],
        [1.53, r - 0.16],
        [1.29, r - 0.31],
        [0.34, r * 0.66],
        [0.34, 0],
    ]);
    ring(group, s.brass, 1.49, r - 0.078, 0.076);
    if (ice) {
        const amount = ice === "cube" ? 5 : ice === "crushed" ? 26 : 1;
        const mesh = crystals(ice, amount),
            o = new T.Object3D();
        for (let i = 0; i < amount; i++) {
            const angle = 2.399 * i;
            const size = iceRadius(ice);
            const distance = i === 0 ? 0 : ice === "cube" ? 2.49 : Math.abs(Math.sin(i * 17)) * 3.13;
            const y = ice === "block" ? size * 0.8 + 0.38 : size + 0.38 + (i === 0 && amount > 1 ? size * 1.26 : (i % 3) * 0.3);
            o.position.set(Math.cos(angle) * distance, y, Math.sin(angle) * distance);
            o.rotation.set(ice === "block" ? 0 : 0.14 + i, 0.24 + i * 0.38, i * 0.56);
            o.scale.setScalar(size);
            o.updateMatrix();
            mesh.setMatrixAt(i, o.matrix);
        }
        group.add(mesh);
    } else if (fruit) {
        const item = garnish(s, fruit, false);
        const bottle = fruit === "powder" || fruit === "bitters";
        item.position.y = bottle ? 2.58 : 1.73;
        if (!bottle) {
            item.rotation.x = -0.85;
            item.rotation.z = 0.31;
            if (fruit === "rosemary" || fruit === "cinnamon") {
                item.scale.setScalar(0.73);
                item.rotation.x = -1.46;
                item.rotation.z = 1.34;
            }
        }
        group.add(item);
    }
    return group;
}

export function rimDish(s: Studio) {
    const group = saucer(s);
    const crystals = texture(256, 256, (ctx) => {
        ctx.fillStyle = "#f1e5c6";
        ctx.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 6500; i++) {
            ctx.fillStyle = i % 4 ? "#fffcebce" : "#7044165e";
            ctx.fillRect(((i * 0.753921) % 1) * 256, ((i * 0.31754) % 1) * 256, 2.19, 2.08);
        }
    });
    const grains = new T.MeshStandardMaterial({ map: crystals, roughness: 0.61 });
    part(group, grains, new T.CircleGeometry(4.14, 64), 0, 1.337).rotation.x = -Math.PI * 0.5;
    return { group, grains };
}
