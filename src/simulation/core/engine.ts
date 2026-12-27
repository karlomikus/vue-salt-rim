import { addIce, iceAmount, iceView, iceVolume, meltIce, transferIce, type Ice } from "./ice";
import { bottle, colorOf, fmt, resized, sparkling, sumMl, type Dose, type Inventory } from "./recipe";
import type { Action, GarnishId, IceKind, ToolId, VesselId, VesselView } from "../rendering/types";

export const vessels: VesselId[] = ["glass", "jigger", "shaker", "mixing", "blender"];
export const actions: Action[] = [
    "measure",
    "pour",
    "transfer",
    "ice",
    "shake",
    "dryShake",
    "stir",
    "muddle",
    "blend",
    "layer",
    "strain",
    "doubleStrain",
    "chill",
    "rim",
    "top",
    "express",
    "garnish",
    "finish",
];
export const garnishes: GarnishId[] = [
    "lemon",
    "lime",
    "orange",
    "mint",
    "cherry",
    "twist",
    "olive",
    "pineapple",
    "powder",
    "grapefruit",
    "cucumber",
    "basil",
    "rosemary",
    "apple",
    "cinnamon",
    "bitters",
];
export const dispensing: Job["action"][] = ["measure", "pour", "top", "layer"];
export const pourMlPerSecond = 15;
export const moving: Job["action"][] = ["transfer", "strain", "doubleStrain"];
export const mixing: Job["action"][] = ["shake", "dryShake", "blend", "stir", "muddle"];
export type Rim = "salt" | "sugar";
export type Job = {
    action: Action | "emptyIce";
    to: VesselId;
    from?: VesselId;
    part?: Dose;
    ice?: IceKind;
    iceMl?: number;
    rim?: Rim;
    rimFraction?: number;
    garnish?: GarnishId;
    extraGarnish?: GarnishId[];
    approximateGarnish?: boolean;
    tool?: ToolId;
    seconds?: number;
    dilution?: number;
    limit?: number;
    drainIce?: boolean;
    float?: boolean;
};
export type Issue =
    | "empty"
    | "target"
    | "pickMaterial"
    | "badAmount"
    | "dryWithIce"
    | "carbonated"
    | "noIce"
    | "source"
    | "full"
    | "rimFirst"
    | "noDrink"
    | "finished"
    | "noIceToRemove"
    | "tooLarge";
export interface Layer {
    parts: Dose[];
    water: number;
}
export interface Vessel {
    capacity: number;
    layers: Layer[];
    // Last single addition to an existing mix, until stirred or transferred.
    lastPour?: number;
    ice: Ice;
    // The finely blended part of ice.crushed. Never counted as extra ice.
    slushMl: number;
    temperature: number;
    chilled: boolean;
    bubbles: number;
    foam: number;
    crushed: boolean;
    rim?: Rim;
    rimFraction?: number;
    garnish: GarnishId[];
    zest?: GarnishId;
}
export type Counter = Record<VesselId, Vessel>;
export type Bench = { cups: Counter; finished: boolean };
export type Result = { issue: Issue; state?: never } | { state: Bench; issue?: never; overflow: number; moved: number };

function empty(capacity: number): Vessel {
    return { capacity, layers: [], ice: {}, slushMl: 0, temperature: 22, chilled: false, bubbles: 0, foam: 0, crushed: false, garnish: [] };
}

export function setup(capacity: number): Bench {
    return { cups: { glass: empty(capacity), jigger: empty(60), shaker: empty(750), mixing: empty(600), blender: empty(1200) }, finished: false };
}

const layerVolume = (layer: Layer) => sumMl(layer.parts) + layer.water;
export const contents = (cup: Vessel) => cup.layers.flatMap((l) => l.parts);
export const dilution = (cup: Vessel) => cup.layers.reduce((n, l) => n + l.water, 0);
export const volume = (cup: Vessel) => cup.layers.reduce((n, l) => n + layerVolume(l), 0);
export function space(cup: Vessel) {
    const ml = cup.capacity - volume(cup) - iceVolume(cup.ice);
    // Partial transfers can leave a sub-nanolitre floating point remainder.
    return ml > 1e-9 ? ml : 0;
}

function combine(cup: Vessel) {
    delete cup.lastPour;
    // Reuniting split portions must not double the ingredient rows on each pass.
    cup.layers = [{ parts: aggregate(contents(cup)), water: dilution(cup) }];
}

function take(source: Vessel, amount: number): Layer[] {
    delete source.lastPour;
    const layers: Layer[] = [];
    let remaining = amount;
    // The upper layer exits first. Keep the concentrations of both fractions.
    while (source.layers.length && remaining > 0) {
        const top = source.layers[source.layers.length - 1]!;
        const ml = layerVolume(top);
        if (remaining + 1e-9 >= ml) {
            layers.push(source.layers.pop()!);
            remaining -= ml;
        } else {
            const f = remaining / ml;
            layers.push({ parts: top.parts.map((p) => resized(p, f)), water: top.water * f });
            top.parts = top.parts.map((p) => resized(p, 1 - f));
            top.water *= 1 - f;
            remaining = 0;
        }
    }
    return layers;
}

function fill(cup: Vessel, incoming: Layer[], temperature: number, bubbles: number, foam: number, layered: boolean) {
    const before = volume(cup);
    const added = incoming.reduce((n, l) => n + layerVolume(l), 0);
    if (added) {
        // A pre-chilled empty glass absorbs less heat. Ten ml is an effective heat capacity, not additional liquid.
        const heat = before || (cup.chilled ? 10 : 0);
        cup.temperature = (heat * cup.temperature + added * temperature) / (heat + added);
        cup.bubbles = (cup.bubbles * before + bubbles * added) / (before + added);
        cup.foam = (cup.foam * before + foam * added) / (before + added);
    }
    cup.layers.push(...incoming);
    if (!layered) {
        combine(cup);
        if (before && added && incoming.length === 1 && incoming[0]!.parts.length === 1) cup.lastPour = incoming[0]!.parts[0]!.id;
    }
}

function cool(cup: Vessel, requested: number) {
    const crushed = cup.ice.crushed;
    const melt = meltIce(cup.ice, requested);
    if (melt <= 0) return;
    if (crushed) cup.slushMl = (cup.slushMl / crushed) * (cup.ice.crushed ?? 0);
    const temp = cup.temperature;
    cup.temperature = Math.max(0, temp - (melt * (80 + temp)) / (volume(cup) + melt));
    cup.layers[0]!.water += melt;
}

function mix(cup: Vessel, job: Job) {
    combine(cup);
    const { action, seconds } = job;
    const effort = Math.min(2, (seconds ?? 10) / 10);
    if (action === "muddle") {
        cup.crushed = true;
        return;
    }
    if (action !== "dryShake") {
        const percent = job.dilution ?? (action === "stir" ? 20 : 25);
        const desired = (sumMl(contents(cup)) * percent) / 100;
        cool(cup, Math.max(0, desired - dilution(cup)) * effort);
    }
    if (action === "blend") {
        const ml = iceVolume(cup.ice);
        if (ml) cup.ice = { crushed: ml };
        cup.slushMl = ml;
        cup.crushed = true;
    }
    const aeration = action === "dryShake" ? 0.9 : action === "blend" ? 0.5 : action === "shake" ? 0.38 : 0;
    cup.foam = Math.min(1, cup.foam * (action === "stir" ? 0.7 : 1) + aeration * effort);
    cup.bubbles *= action === "stir" ? 0.82 : 0.35;
}

// Each operation returns a new value. Untouched vessels are shared between undo frames.
export function apply(state: Bench, job: Job, stock: Inventory): Result {
    const { action, to, from, part } = job;
    if (state.finished) return { issue: "finished" };
    const cups = { ...state.cups };
    const target = (cups[to] = structuredClone(cups[to]));
    let overflow = 0,
        moved = 0;
    if (dispensing.includes(action)) {
        if (!part || !stock.has(part.id)) return { issue: "pickMaterial" };
        if (![part.amount, part.ml].every((n) => Number.isFinite(n) && n >= 0) || (!part.amount && !part.ml && !part.unspecified)) return { issue: "badAmount" };
        if (action === "measure" && to !== "jigger") return { issue: "target" };
        moved = Math.min(space(target), part.ml);
        if (!moved && part.ml) return { issue: "full" };
        overflow = part.ml - moved;
        const accepted = overflow ? { ...resized(part, moved / part.ml), ml: moved } : part;
        const gas = sparkling(stock.get(part.id)!, part.note);
        fill(target, [{ parts: [accepted], water: 0 }], gas ? 6 : 20, gas ? 1 : 0, 0, action === "layer");
        if (action !== "layer") cool(target, moved * 0.032);
    } else if (moving.includes(action)) {
        if (!from || from === to) return { issue: "source" };
        const source = (cups[from] = structuredClone(cups[from]));
        const available = volume(source);
        if (!source.layers.length) return { issue: "empty" };
        if (job.drainIce) {
            target.ice = {};
            target.slushMl = 0;
        }
        const requested = Math.min(available, job.limit ?? available);
        if (job.limit !== undefined && !(job.limit > 0)) return { issue: "badAmount" };
        moved = Math.min(space(target), requested);
        if (!moved && requested) return { issue: "full" };
        overflow = requested - moved;
        const batch = available ? take(source, moved) : source.layers.splice(0);
        // A coarse strainer catches whole pieces but can pass crushed pulp.
        // Retain the dose for recipe, cost and extraction, not as a visible chunk.
        if (action === "doubleStrain" || (action === "strain" && !source.crushed)) {
            for (const layer of batch) for (const p of layer.parts) if (!p.ml) p.filtered = true;
        }
        fill(target, batch, source.temperature, source.bubbles, source.foam, !!job.float || (action === "transfer" && batch.length > 1));
        target.crushed = target.crushed || (action !== "doubleStrain" && source.crushed);
        if (action === "transfer" && !source.layers.length && from !== "jigger") {
            const crushed = source.ice.crushed;
            transferIce(source.ice, target.ice, space(target));
            if (crushed) {
                const retained = (source.slushMl / crushed) * (source.ice.crushed ?? 0);
                target.slushMl += source.slushMl - retained;
                source.slushMl = retained;
            }
            overflow += iceVolume(source.ice);
        }
        if (!source.layers.length) {
            source.bubbles = 0;
            source.foam = 0;
            source.crushed = false;
        }
    } else if (action === "ice") {
        if (to === "jigger") return { issue: "target" };
        const kind = job.ice ?? "cube";
        const ml = job.iceMl ?? iceAmount(kind);
        if (!(ml > 0) || !Number.isFinite(ml)) return { issue: "badAmount" };
        if (space(target) < ml && (kind === "sphere" || kind === "block")) return { issue: "tooLarge" };
        moved = Math.min(ml, space(target));
        if (!moved) return { issue: "full" };
        addIce(target.ice, kind, moved);
        overflow = ml - moved;
        if (part) target.layers.push({ parts: [part], water: 0 });
        if (volume(target)) cool(target, volume(target) * (kind === "crushed" ? 0.055 : 0.024));
    } else if (action === "emptyIce") {
        if (!iceVolume(target.ice)) return { issue: "noIceToRemove" };
        target.ice = {};
        target.slushMl = 0;
    } else if (mixing.includes(action)) {
        if (to === "jigger" || (["shake", "dryShake"].includes(action) && to !== "shaker") || (action === "blend" && to !== "blender")) return { issue: "target" };
        if (!target.layers.length) return { issue: "empty" };
        if (action === "dryShake" && iceVolume(target.ice)) return { issue: "dryWithIce" };
        if (["shake", "dryShake", "blend"].includes(action) && target.bubbles > 0) return { issue: "carbonated" };
        if (action === "shake" && !iceVolume(target.ice)) return { issue: "noIce" };
        mix(target, job);
    } else if (action === "chill") {
        target.chilled = true;
        if (!target.layers.length) target.temperature = 4;
    } else if (action === "rim") {
        if (to !== "glass") return { issue: "target" };
        if (target.layers.length) return { issue: "rimFirst" };
        target.rim = job.rim ?? "salt";
        target.rimFraction = job.rimFraction ?? 1;
    } else if (action === "express") {
        target.zest = job.garnish ?? "orange";
    } else if (action === "garnish") {
        target.garnish.push(job.garnish ?? "lime", ...(job.extraGarnish ?? []));
    } else if (action === "finish" && !cups.glass.layers.length) return { issue: "noDrink" };

    return { state: { cups, finished: action === "finish" }, overflow: fmt(overflow), moved };
}

// A laboratory draft is already mixed. Use its saved vessel if the user has
// not edited the proportions, otherwise rebuild the state from the new recipe.
export function preparedDrink(capacity: number, parts: Dose[], water: number, stock: Inventory, layered: boolean): Vessel {
    const v = empty(capacity);
    for (const part of parts) {
        const gas = sparkling(stock.get(part.id)!, part.note);
        fill(v, [{ parts: [part], water: 0 }], gas ? 6 : 20, gas ? 1 : 0, 0, layered);
    }
    delete v.lastPour;
    if (water && layered && volume(v)) {
        // A draft's melt belongs to the existing layers. Adding it as a
        // final unmixed pour would either erase the layers or create a new one.
        const ml = volume(v);
        for (const layer of v.layers) layer.water = water * (layerVolume(layer) / ml);
        v.temperature *= ml / (ml + water);
        v.bubbles *= ml / (ml + water);
    } else if (water) fill(v, [{ parts: [], water }], 0, 0, 0, false);
    return v;
}

// A finishing drizzle diffuses through the drink. It is still a single
// mixture for transfer and accounting, unlike a spoon-layered float.
const drizzles = new Set(["grenadine-syrup", "creme-de-mure", "creme-de-cassis", "raspberry-syrup"]);
function gradient(cup: Vessel, stock: Inventory) {
    if (cup.lastPour === undefined || cup.layers.length !== 1 || !drizzles.has(stock.get(cup.lastPour)!.catalog_id ?? "")) return;
    const { parts, water } = cup.layers[0]!;
    const syrup = parts.filter((part) => part.id === cup.lastPour);
    const base = parts.filter((part) => part.id !== cup.lastPour);
    if (!sumMl(base)) return;
    return { top: colorOf(base, water, stock).color, bottom: colorOf(syrup, 0, stock).color, fraction: sumMl(syrup) / volume(cup) };
}

export function viewOf(cup: Vessel, stock: Inventory): VesselView {
    const parts = contents(cup);
    const head = parts.some((p) => ["espresso", "egg-white", "aquafaba"].includes(stock.get(p.id)!.catalog_id ?? ""));
    return {
        ml: volume(cup),
        capacity: cup.capacity,
        ...colorOf(parts, dilution(cup), stock),
        gradient: gradient(cup, stock),
        layers: cup.layers.filter((l) => layerVolume(l) > 0).map((l) => ({ ml: layerVolume(l), ...colorOf(l.parts, l.water, stock) })),
        ...iceView(cup.ice),
        slushMl: cup.slushMl,
        foam: Math.min(1, cup.foam * (head ? 2.35 : 1)),
        bubbles: cup.bubbles,
        chilled: cup.chilled,
        rim: cup.rim,
        rimFraction: cup.rimFraction,
        garnish: cup.garnish,
        crushed: cup.crushed,
        solids: parts
            .filter((p) => !p.filtered && !p.ml && stock.get(p.id)?.zh?.vessel === "solid" && stock.get(p.id)?.catalog_id !== "crushed-ice")
            .map((p) => bottle(stock.get(p.id)!)),
    };
}

export function viewAll(state: Bench, stock: Inventory) {
    return Object.fromEntries(vessels.map((id) => [id, viewOf(state.cups[id], stock)])) as Record<VesselId, VesselView>;
}

export function aggregate(parts: Dose[]) {
    const rows: Dose[] = [];
    for (const part of parts) {
        const existing = rows.find(
            (row) =>
                row.id === part.id &&
                row.units === part.units &&
                row.note === part.note &&
                row.optional === part.optional &&
                row.specified === part.specified &&
                (row.amountMax == null) === (part.amountMax == null),
        );
        if (existing) {
            if (!part.filtered) delete existing.filtered;
            existing.amount += part.amount;
            existing.ml += part.ml;
            if (part.amountMax != null) existing.amountMax = existing.amountMax! + part.amountMax;
        } else rows.push({ ...part });
    }
    return rows;
}

export function cueFor(job: Job, id: number) {
    if (job.action === "emptyIce") return;
    return {
        id,
        action: job.action,
        to: job.to,
        from: job.from ?? (dispensing.includes(job.action) ? ("bottle" as const) : undefined),
    };
}
