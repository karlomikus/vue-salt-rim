import type { Action, Cue, SceneProps, VesselId, VesselView } from "@/simulation/rendering/types";
import { iceTypes, iceView, type Ice } from "../core/ice";

export const vesselIds: VesselId[] = ["glass", "jigger", "shaker", "mixing", "blender"];
export const pouring = new Set<Action>(["measure", "pour", "top", "layer", "transfer", "strain", "doubleStrain"]);
export const mixing = new Set<Action>(["shake", "dryShake", "stir", "blend", "muddle"]);
export const pourLeadMs = (reduced: boolean) => (reduced ? 90 : 257);
export const cueTimeScale = (cue: Cue, reduced: boolean) => (cue.demo ? 1.52 : reduced && !cue.live ? 0.32 : 1);
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export function ramp(x: number, start: number, end: number) {
    const f = clamp((x - start) / (end - start));
    return f * f * (3 - 2 * f);
}

const duration: Record<Action, number> = {
    measure: 1500,
    pour: 1450,
    top: 1450,
    transfer: 1400,
    ice: 1050,
    shake: 1920,
    dryShake: 1840,
    stir: 1740,
    blend: 1830,
    muddle: 1620,
    layer: 1890,
    strain: 1690,
    doubleStrain: 1900,
    chill: 1140,
    rim: 1400,
    express: 1240,
    garnish: 1050,
    finish: 920,
};

type Vessels = SceneProps["vessels"];
type Source = NonNullable<Cue["from"]>;
// Animation pose shared by the two views. The controller owns the dose.
export const pourPose = (source: Source) => (source === "bottle" ? 109 : 107);
export interface Frame extends SceneProps {
    now: number;
    dt: number;
    progress: number;
    lifted: number;
    flowing: number;
    agitation: number;
    active: boolean;
    source: Source;
    destination: VesselId;
    finished: boolean;
    dispensed: number;
}

function vesselsCopy(vessels: Vessels) {
    const copy = {} as Vessels;
    for (const id of vesselIds) {
        const v = vessels[id];
        copy[id] = { ...v, iceMix: v.iceMix && { ...v.iceMix }, layers: v.layers?.map((l) => ({ ...l })), garnish: v.garnish?.slice(), solids: v.solids?.map((s) => ({ ...s })) };
    }
    return copy;
}
function snapshot(input: SceneProps): SceneProps {
    return { ...input, bottle: input.bottle && { ...input.bottle }, cue: input.cue && { ...input.cue }, vessels: vesselsCopy(input.vessels) };
}
function sourceOf(cue?: Cue): Source {
    if (cue?.from) return cue.from;
    if (cue?.action === "transfer") return "jigger";
    if (cue?.action === "strain" || cue?.action === "doubleStrain") return "shaker";
    return "bottle";
}

function layers(v: VesselView) {
    if (v.layers?.length) return v.layers;
    return v.ml ? [{ ml: v.ml, color: v.color, opacity: v.opacity }] : [];
}

export function mixColor(a: string, b: string, t: number) {
    if (a === b) return a;
    const unpack = (s: string) => Number.parseInt(s.length === 4 ? s.slice(1).replace(/./g, "$&$&") : s.slice(1), 16);
    const x = unpack(a),
        y = unpack(b);
    return (
        "#" +
        [16, 8, 0]
            .map((bits) =>
                Math.round(((x >> bits) & 255) * (1 - t) + ((y >> bits) & 255) * t)
                    .toString(16)
                    .padStart(2, "0"),
            )
            .join("")
    );
}

function iceParts(v: VesselView): Ice {
    return v.iceMix ? { ...v.iceMix } : v.iceMl ? { [v.ice ?? "cube"]: v.iceMl } : {};
}

// The shader draws suspended ice. Only the remaining pieces should collide.
export function looseIce(v: VesselView) {
    if (!v.slushMl || !v.ml) return v;
    const parts = iceParts(v);
    const loose = parts.crushed! - v.slushMl;
    if (loose > 1e-8) parts.crushed = loose;
    else delete parts.crushed;
    return iceView(parts);
}

function interpolate(a: VesselView, b: VesselView, f: number): VesselView {
    if (f <= 0) return a;
    if (f >= 1) return b;
    const lerp = (x = 0, y = 0) => x + (y - x) * f;
    const view = {
        ...b,
        ml: lerp(a.ml, b.ml),
        iceMl: lerp(a.iceMl, b.iceMl),
        slushMl: lerp(a.slushMl, b.slushMl),
        foam: lerp(a.foam, b.foam),
        bubbles: lerp(a.bubbles, b.bubbles),
    };
    if (a.iceMix || b.iceMix || a.ice !== b.ice) {
        const from = iceParts(a);
        const to = iceParts(b);
        const parts: Ice = {};
        for (const kind of iceTypes) {
            const ml = lerp(from[kind], to[kind]);
            if (ml > 0) parts[kind] = ml;
        }
        Object.assign(view, iceView(parts));
    }
    view.color = !a.ml ? b.color : !b.ml ? a.color : mixColor(a.color, b.color, f);
    view.opacity = !a.ml ? b.opacity : !b.ml ? a.opacity : lerp(a.opacity ?? 0.64, b.opacity ?? 0.64);
    if (a.gradient || b.gradient) {
        view.gradient = {
            top: mixColor(a.gradient?.top ?? a.color, b.gradient?.top ?? b.color, f),
            bottom: mixColor(a.gradient?.bottom ?? a.color, b.gradient?.bottom ?? b.color, f),
            fraction: lerp(a.gradient?.fraction, b.gradient?.fraction),
        };
    }
    const previous = layers(a),
        next = layers(b);
    if (previous.length > 1 && next.length === 1 && b.ml >= a.ml) {
        // A stir turns visible strata into one colour. Keep each interface
        // during the motion, fading its tint before removing it.
        view.layers = previous.map((l) => ({
            ml: (l.ml * view.ml) / a.ml,
            color: mixColor(l.color, b.color, f),
            opacity: lerp(l.opacity ?? 0.64, b.opacity ?? 0.64),
        }));
    } else if (previous.length > 1 || next.length > 1) {
        view.layers = Array.from({ length: Math.max(previous.length, next.length) }, (_, i) => {
            const old = previous[i],
                part = next[i];
            const first = old ?? part!,
                last = part ?? old!;
            return { ml: lerp(old?.ml, part?.ml), color: mixColor(first.color, last.color, f), opacity: lerp(first.opacity ?? 0.64, last.opacity ?? 0.64) };
        });
    } else view.layers = undefined;
    if (f < 0.5) {
        view.garnish = a.garnish;
        view.rim = a.rim;
        view.rimFraction = a.rimFraction;
        view.chilled = a.chilled;
        view.solids = a.solids;
        view.crushed = a.crushed;
    }
    return view;
}

export class Motion {
    private state: SceneProps;
    private before: Vessels;
    private after: Vessels;
    private start = 0;
    private last = 0;
    private cue?: Cue;
    private releasing = false;
    private holdLift = 0;
    private heldBottle?: SceneProps["bottle"];
    private readonly done: (id: number) => void;

    constructor(input: SceneProps, done: (id: number) => void) {
        this.state = snapshot({ ...input, cue: undefined });
        this.before = this.after = this.state.vessels;
        this.done = done;
        if (input.cue) this.change(input, Number.NaN);
    }

    change(input: SceneProps, now: number) {
        const next = snapshot(input);
        const cue = next.cue;
        if (cue && cue.id !== this.state.cue?.id) {
            this.before = vesselsCopy(this.state.vessels);
            this.after = cue.demo ? vesselsCopy(cue.demo) : next.vessels;
            this.start = now;
            this.cue = cue;
            this.releasing = false;
        } else if (this.cue?.live && !cue?.live && !this.releasing) {
            this.releasing = true;
            this.heldBottle = next.bottle?.name === this.state.bottle?.name ? next.bottle : this.state.bottle;
            this.start = now;
        } else if (!this.releasing && !cue) {
            this.cue = undefined;
        } else if (this.cue && cue && !this.releasing) {
            this.cue = cue;
            if (!cue.demo) this.after = next.vessels;
        }
        this.state = next;
    }

    sample(now: number, reduced = false): Frame {
        const dt = clamp((now - this.last) * 0.001, 0, 0.16);
        this.last = now;
        const cue = this.cue;
        if (cue && Number.isNaN(this.start)) this.start = now;
        const elapsed = now - this.start;
        const length = cue ? duration[cue.action] * cueTimeScale(cue, reduced) : 1;
        const entering = ramp(elapsed, 0, pourLeadMs(reduced));
        const leaving = ramp(elapsed, 0, reduced ? 90 : 276);
        const progress = cue ? (cue.live ? (this.releasing ? 0.7 + 0.3 * leaving : 0.5 * entering) : clamp(elapsed / length)) : 1;
        const active = !!cue && progress < 1;
        const action = cue?.action;
        if (cue?.live && !this.releasing) this.holdLift = entering;
        const lifted = active ? (cue.live ? this.holdLift * (this.releasing ? 1 - leaving : 1) : ramp(progress, 0, 0.25) * (1 - ramp(progress, 0.748, 1))) : 0;
        const flowing = action && pouring.has(action) && !this.releasing ? ramp(lifted, cue?.live ? 0.99 : 0.89, 1) : 0;
        const agitation = action && mixing.has(action) ? lifted : flowing * 0.58;
        const destination = cue?.to ?? this.state.target;
        const source = sourceOf(cue);
        let vessels = this.state.vessels;
        if (active && !cue.live) {
            const f = ramp(progress, 0.221, 0.783);
            vessels = { ...this.after };
            for (const id of vesselIds) vessels[id] = interpolate(this.before[id], this.after[id], f);
            // Add solid pieces only as the tongs release. They don't grow
            // continuously like the volume in a pouring operation.
            if (cue.action === "ice") vessels[destination] = (progress < 0.5 ? this.before : this.after)[destination];
        }
        if (cue && !active) {
            this.cue = undefined;
            this.releasing = false;
            if (!cue.live) this.done(cue.id);
        }
        let bottle = this.releasing ? this.heldBottle : this.state.bottle;
        const dispensing = source === "bottle" && cue && pouring.has(cue.action);
        const dispensed = dispensing ? Math.max(0, vessels[destination].ml - this.before[destination].ml) : 0;
        if (bottle?.usedMl !== undefined && dispensing && active && !cue.live) {
            // The engine commits a discrete dose before its animation. Rewind
            // just that dose in this frame, leaving the real inventory alone.
            const dose = cue.demo ? 0 : Math.max(0, this.after[destination].ml - this.before[destination].ml);
            bottle = { ...bottle, usedMl: Math.max(0, bottle.usedMl - dose + dispensed) };
        }
        return {
            ...this.state,
            bottle,
            now,
            dt,
            cue: active ? cue : undefined,
            vessels,
            progress,
            lifted,
            flowing,
            agitation,
            active,
            source,
            destination,
            dispensed,
            finished: cue?.action === "finish" && cue.demo ? active : (this.state.finished ?? (this.state.cue?.action === "finish" && !this.state.cue.demo)),
        };
    }
}
