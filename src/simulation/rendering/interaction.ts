import { clamp, ramp, vesselIds, type Frame } from "@/simulation/rendering/motion";
import type { SceneItem, ToolId, VesselId } from "@/simulation/rendering/types";

export interface Anchor {
    item: SceneItem;
    x: number;
    y: number;
    mouth: number;
    radius: number;
    label?: Pick<DOMRectReadOnly, "left" | "right" | "top" | "bottom">;
}

type Marker = Pick<Anchor, "item" | "x" | "y">;

// Keep phone labels near their projected objects. Try the projected point
// first, then the nearest free edge of a placed label. The original order
// remains the keyboard order, even when the camera rotates.
export function markerLayout(anchors: Anchor[], width: number, height: number): Marker[] {
    if (width > 590) return anchors;
    const placed = new Map<SceneItem, Marker>();
    const dx = Math.min(width * 0.16, 75), dy = 27;
    const ice = anchors.find((a) => a.item === "ice");
    for (const a of anchors.slice().sort((a, b) => b.x - a.x || a.y - b.y)) {
        const x = clamp(a.x, dx / 2, width - dx / 2);
        // A phone can adjust a touch near a button to hit that button.
        // Keep the bottle caption clear of the plate just in front of it.
        const bottom = a.item === "bottle" && ice && Math.abs(ice.x - x) < dx ? ice.y - ice.radius : height;
        const y = clamp(a.y, 0, bottom - 29);
        const point = { item: a.item, x, y };
        const neighbours = [...placed.values()];
        const xs = [x, ...neighbours.flatMap((p) => [p.x - dx, p.x + dx])];
        const ys = [y, ...neighbours.flatMap((p) => [p.y - dy, p.y + dy])];
        let distance = Infinity;
        for (const cy of ys) {
            if (cy < 0 || cy > height - 29 || distance === 0) continue;
            for (const cx of xs) {
                if (cx < dx / 2 || cx > width - dx / 2) continue;
                const d = (cx - x) ** 2 + (cy - y) ** 2;
                if (d >= distance || neighbours.some((p) => Math.abs(cx - p.x) < dx - 0.01 && Math.abs(cy - p.y) < dy - 0.01)) continue;
                distance = d;
                point.x = cx;
                point.y = cy;
            }
        }
        placed.set(a.item, point);
    }
    return anchors.map((a) => placed.get(a.item)!);
}

export interface Drag {
    item: SceneItem;
    x: number;
    y: number;
    over?: VesselId;
}

export interface Controls {
    yaw: number;
    elevation: number;
    hover?: SceneItem;
    drag?: Drag;
}

export const isVessel = (item: SceneItem): item is VesselId => vesselIds.includes(item as VesselId);

export function usingPress(f: Frame) {
    return f.tool === "press" && f.source === "bottle" && f.bottle?.kind === "juice" && ["measure", "pour", "top"].includes(f.cue?.action ?? "");
}

export function squeeze(f: Frame) {
    const force = f.cue?.live ? 0.72 + 0.24 * Math.sin(f.now * 0.011) : ramp(f.progress, 0.21, 0.43) * (1 - ramp(f.progress, 0.63, 0.78));
    return force * ramp(f.lifted, 0.64, 1);
}

export function stations(frame: Frame): VesselId[] {
    const work: VesselId[] = [];
    const needs = (id: VesselId) =>
        id === frame.target ||
        id === frame.destination ||
        id === frame.source ||
        id === frame.tool ||
        frame.vessels[id].ml > 0 ||
        !!frame.vessels[id].iceMl ||
        !!frame.vessels[id].solids?.length;
    if (needs("mixing")) work.push("mixing");
    if (needs("blender")) work.push("blender");
    if (!work.length || needs("shaker") || ["boston", "french", "cobbler"].includes(frame.tool ?? "")) work.push("shaker");
    if (work.includes(frame.destination)) work.sort((a, b) => Number(b === frame.destination) - Number(a === frame.destination));
    return work;
}

export function activeTool(frame: Frame): ToolId {
    switch (frame.cue?.action) {
        case "stir":
        case "layer":
            return "spoon";
        case "muddle":
            return "muddler";
        case "ice":
            return frame.ice === "crushed" ? "scoop" : "tongs";
        case "garnish":
            return frame.tool === "pick" ? "pick" : "tweezers";
        case "express":
            return "peeler";
        case "strain":
        case "doubleStrain":
            return frame.source === "mixing" || frame.tool === "julep" ? "julep" : "hawthorne";
    }
    const selected = frame.tool;
    if (!selected || ["boston", "french", "cobbler", "blender", "mixing", "jigger"].includes(selected)) return "spoon";
    return selected;
}

// Use the projected opening and body, rather than an exact pixel hit on the
// thin glass wall. The larger initial target is accessible on touch screens.
export function aim(anchors: Anchor[], item: SceneItem, x: number, y: number): Drag {
    let best = Infinity,
        over: VesselId | undefined;
    for (const a of anchors) {
        if (item === a.item || !isVessel(a.item)) continue;
        // A drop onto the name targets that vessel, even below a short glass.
        const label = a.label;
        if (label && x >= label.left && x <= label.right && y >= label.top && y <= label.bottom) return { item, x, y, over: a.item };
        const span = Math.max(54, a.y - a.mouth);
        const radius = Math.max(a.radius, 26);
        const away = Math.abs(x - a.x) / radius;
        const above = (a.mouth - y) / span;
        if (away > 1.2 || above < -1.13 || above > 1.35) continue;
        const score = away + 0.32 * Math.abs(above);
        if (score < best) {
            over = a.item;
            best = score;
        }
    }
    return { item, x, y, over };
}

export function findItem(anchors: Anchor[], x: number, y: number) {
    return anchors.find((a) => Math.abs(x - a.x) < Math.max(20, a.radius) && y >= a.mouth - 7 && y <= a.y + 8)?.item;
}
