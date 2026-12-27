import { profiles } from "@/simulation/rendering/profiles";
import type { Frame } from "@/simulation/rendering/motion";
import { stations, type Anchor } from "@/simulation/rendering/interaction";
import type { SceneItem } from "@/simulation/rendering/types";

export function focus(f: Frame) {
    if (f.finished) return "glass";
    if (f.view === "close" && !f.active) return f.destination;
}

export function overhead(f: Frame) {
    return f.view === "top" && !f.active && !f.finished;
}

export function scaleFor(w: number, h: number) {
    return Math.min(w / 85, h / 50);
}

export function simpleLayout(f: Frame, w: number, h: number): Anchor[] {
    const subject = focus(f);
    if (subject) {
        const [top, radius] = profiles[subject === "glass" ? f.glass : subject].at(-1)!;
        const zoom = Math.min((w * 0.6) / (radius * 2 + 4), (h * 0.73) / (top + 4));
        const y = h * 0.82;
        return [{ item: subject, x: w * 0.5, y, radius: radius * zoom, mouth: y - zoom * top }];
    }
    const scale = scaleFor(w, h);
    const make = (item: SceneItem, x: number, y: number, r: number, height: number): Anchor => ({ item, x: w * x, y: y * h, radius: scale * r, mouth: y * h - scale * height });
    const work = stations(f);
    const gap = 0.41 / work.length;
    const anchors = [
        make("bottle", 0.116, 0.653, 4, 24),
        make("jigger", 0.278, 0.653, 3, 11.1),
        make("glass", 0.45, 0.653, profiles[f.glass].at(-1)![1] * (f.glass === "punch-bowl" ? 0.56 : 1), profiles[f.glass].at(-1)![0] * (f.glass === "punch-bowl" ? 0.56 : 1)),
        ...work.map((v, i) => {
            const [top, radius] = profiles[v === "glass" ? f.glass : v].at(-1)!;
            return make(v, 0.58 + gap * (0.49 + i), 0.653, radius, top);
        }),
        make("ice", 0.185, 0.883, 5, 5),
        make("tool", 0.475, 0.883, 12, 5),
        make("garnish", 0.81, 0.883, 5, 5),
    ];
    if (overhead(f))
        for (const a of anchors) {
            if (a.item === "ice" || a.item === "tool" || a.item === "garnish") continue;
            a.y = h * 0.42 + a.radius;
            a.mouth = h * 0.42 - a.radius;
        }
    return anchors;
}
