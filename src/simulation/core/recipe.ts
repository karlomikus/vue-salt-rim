import type { components } from "@/api/api";
import { unitHandler } from "@/composables/useUnits";
import type { Bottle } from "../rendering/types";
import unitsTable from "@catalog/units.json";
import terms from "@catalog/terms.json";
import { pigment } from "./pigments";

type Schema = components["schemas"];
export type Material = Pick<
    Schema["Ingredient"],
    "id" | "name" | "strength" | "color" | "zh" | "catalog_id" | "units" | "prices" | "taste_descriptors" | "can_be_substituted_with"
> &
    Partial<Pick<Schema["Ingredient"], "hierarchy">>;
export type Formula = Schema["Cocktail"];
export type Step = Schema["PreparationStep"];
export type Method = Schema["CocktailMethod"];
export type Glass = Schema["Glass"];
export type Tool = Schema["Utensil"];

export interface Dose {
    id: number;
    amount: number;
    units: string;
    // For ambiguous quantities the original unit survives, and no volume is assumed
    // unless the API defines a conversion or the user supplied an explicit estimate.
    ml: number;
    optional?: boolean;
    separate?: boolean;
    note?: string | null;
    amountMax?: number | null;
    alternatives?: Schema["CocktailIngredientSubstitute"][];
    // The original ingredient still belongs to the recipe after its solids have been strained out.
    filtered?: boolean;
    specified?: boolean;
    unspecified?: boolean;
}

export function portionFor(m: Material) {
    const units = m.units || (m.zh?.vessel === "solid" ? "whole" : "ml");
    return dose(m.id, units === "ml" ? 30 : units === "cl" ? 3 : 1, units);
}

export const isTopUp = (units: string) => /topup|to top/i.test(units);

const factors: Record<string, number> = unitsTable;
export function dose(id: number, amount: number, units: string, estimate?: number): Dose {
    const unit = units.trim().toLowerCase();
    const factor = unit.includes("spoon") ? unitsTable.barspoon : factors[unit];
    const ml = unitHandler.isUnitConvertable(unit)
        ? unitHandler.convertFromTo(unit, amount, "ml")
        : (estimate ?? (isTopUp(unit) ? unitsTable.topup : factor ? fmt4(amount * factor) : 0));
    return { id, amount, units, ml };
}

const fmt4 = (n: number) => Number(n.toFixed(4));

// After the last transfer out, any dose poured into the mixing glass is a separate serving.
export function companion(drink: Formula) {
    const out = drink.steps.map((s) => s.source).lastIndexOf("mixing");
    return drink.steps
        .slice(out + 1)
        .filter((s) => s.target === "mixing" && s.ingredient_id !== null)
        .map((s) => s.ingredient_id!);
}

export function fromRecipe(drink: Formula): Dose[] {
    const aside = companion(drink);
    return (drink.ingredients ?? []).map((row) => ({
        ...dose(row.ingredient.id, row.amount, row.units),
        separate: aside.includes(row.ingredient.id),
        optional: row.optional,
        unspecified: row.amount === 0,
        note: row.note,
        amountMax: row.amount_max,
        alternatives: row.substitutes,
        specified: row.is_specified,
    }));
}

export function resized(part: Dose, fraction: number): Dose {
    return { ...part, amount: part.amount * fraction, ml: part.ml * fraction, amountMax: part.amountMax ? part.amountMax * fraction : null };
}

export function substitute(part: Dose, replacement: Material): Dose {
    const alternative = part.alternatives?.find((row) => row.ingredient.id === replacement.id);
    return {
        ...dose(replacement.id, alternative?.amount ?? part.amount, alternative?.units ?? part.units),
        amountMax: alternative?.amount_max,
        optional: part.optional,
        separate: part.separate,
    };
}

export const fmt = (n: number) => Number(n.toFixed(2));
export const sumMl = (parts: Dose[]) => parts.reduce((sum, p) => sum + p.ml, 0);
export type Inventory = ReadonlyMap<number, Material>;

const words: Record<string, string | null> = terms.flavor_map;
export function flavorNotes(m: Material) {
    return [...new Set([...(m.zh?.flavor ?? []), ...(m.taste_descriptors ?? []).flatMap((tag) => words[tag.name] || [])])];
}

export function sparkling(m: Material, note?: string | null) {
    return (
        /\b(sparkling|carbonated|fizzy)\b|气泡|起泡|含气/i.test(note ?? "") ||
        m.zh?.vessel === "soda" ||
        flavorNotes(m).includes("气泡") ||
        /\b(soda|tonic water|sparkling|champagne|prosecco|ginger beer|ginger ale|cola)\b|气泡|苏打水|汤力水|香槟|可乐/i.test(m.name)
    );
}

// A creamy tasting note alone does not mean that a liqueur contains dairy.
const isEmulsion = (m: Material) => m.zh?.category === "乳制品" || /(?:^|-)(milk|cream)(?:-|$)/.test(m.catalog_id ?? "");

export function bottle(m: Material, name = m.name): Bottle {
    const kind = m.zh?.vessel ?? (sparkling(m) ? "soda" : "other");
    const original = m.zh?.estimated_color || m.color;
    const tint = original && /^#?[\da-f]{3}$/i.test(original) ? original.replace(/[\da-f]/gi, "$&$&") : original;
    const color = tint && /^#?[\da-f]{6}$/i.test(tint) ? "#" + tint.replace("#", "") : "#d7ebed";
    return {
        name,
        color,
        kind: /tonic water/i.test(m.name) ? "tonic" : kind,
        opacity: kind === "juice" || kind === "solid" || isEmulsion(m) ? 0.91 : /^(#ffffff|#d7ebed)$/i.test(color) ? 0.11 : 0.67,
        abv: m.zh?.strength_unverified ? null : m.strength,
    };
}

// Display only. Dark ingredients tint clear spirits more strongly than the
// reverse. Water has no hue. The visual weights never enter volume or ABV.
export function colorOf(parts: Dose[], water: number, stock: Inventory) {
    let weight = water * 0.24,
        alpha = weight * 0.09,
        scatter = 0,
        ml = water;
    const density = [0, 0, 0];
    const diffuse = [0, 0, 0];
    for (const part of parts) {
        if (!part.ml) continue;
        const m = stock.get(part.id)!;
        const { color, opacity = 0.65, kind } = bottle(m);
        const dye = pigment(m.catalog_id, color, opacity < 0.2);
        const rgb = parseInt(dye.color.slice(1), 16);
        const channels = [rgb >> 16, (rgb >> 8) & 255, rgb & 255];
        const darkness = 1 - Math.max(...channels) / 255;
        const dairy = isEmulsion(m);
        const mass = (part.ml * dye.strength * (dairy ? 2.2 : 1)) / (1 - 0.88 * darkness);
        ml += part.ml;
        weight += mass;
        alpha += Math.max(opacity, darkness) * mass;
        scatter += part.ml * (dairy ? 8 : kind === "juice" ? 3.2 : 0);
        for (let i = 0; i < 3; i++) {
            density[i] += Math.log((channels[i]! + 10) / 265) * mass;
            diffuse[i] += ((channels[i]! - 255) / 255) * mass;
        }
    }
    if (!weight) return { color: "#e2f1f2", opacity: 0.09 };
    // Clear liquids absorb light along the path. Pulp and emulsions return
    // more diffuse light, keeping citrus and dairy mixtures luminous.
    const haze = 1 - Math.exp(-scatter / ml);
    const channels = density.map((d, i) => {
        const transmitted = 265 * Math.exp(d / weight) - 10;
        const reflected = 255 * (1 + diffuse[i]! / weight);
        return Math.round(transmitted + (reflected - transmitted) * haze)
            .toString(16)
            .padStart(2, "0");
    });
    return { color: "#" + channels.join(""), opacity: 1 - (1 - alpha / weight) * (1 - haze) };
}

function priceFor(part: Dose, m: Material, categoryId: number | null) {
    const prices = (m.prices ?? []).flatMap((offer) => {
        if (offer.price_category.id !== categoryId || offer.amount <= 0) return [];
        const sameVolume = unitHandler.isUnitConvertable(part.units) && unitHandler.isUnitConvertable(offer.units);
        if (!sameVolume && part.units !== offer.units) return [];
        const quantity = sameVolume ? unitHandler.convertFromTo(part.units.toLowerCase(), part.amount, offer.units.toLowerCase()) : part.amount;
        return [(quantity * offer.price.price) / offer.amount];
    });
    return prices.length ? Math.min(...prices) : null;
}

export const strengthFromVolume = (ethanol: number, total: number) => (total ? fmt((100 * ethanol) / total) : null);

export function analyze(parts: Dose[], water: number, stock: Inventory, categoryId: number | null = null) {
    const base = sumMl(parts);
    const total = base + water;
    let ethanol = 0,
        cost = 0,
        priced = 0;
    const notes = new Map<string, number>();
    const qualitative = new Set<string>();
    let uncertain = false;
    for (const part of parts) {
        const m = stock.get(part.id)!;
        if (m.zh?.strength_unverified && part.ml) uncertain = true;
        ethanol += (m.strength / 100) * part.ml;
        const price = priceFor(part, m, categoryId);
        if (price !== null) {
            cost += price;
            priced++;
        }
        for (const word of flavorNotes(m)) {
            if (word === "无酒精") continue;
            if (!part.ml) qualitative.add(word);
            else notes.set(word, (notes.get(word) ?? 0) + part.ml);
        }
    }
    return {
        base,
        total,
        water,
        ethanol: uncertain ? null : ethanol,
        abv: uncertain ? null : strengthFromVolume(ethanol, total),
        uncertain,
        cost: priced ? fmt(cost) : null,
        missingPrices: parts.length - priced,
        unknownUnits: parts.filter((p) => !p.ml),
        estimated: parts.filter((p) => p.ml && !unitHandler.isUnitConvertable(p.units)),
        ...colorOf(parts, water, stock),
        // A bar measures the fraction of the finished volume with that descriptor,
        // not sensory intensity. Multiple descriptors may belong to one ingredient.
        flavors: [...notes].map(([name, ml]) => ({ name, percent: fmt((100 * ml) / total) })).sort((a, b) => b.percent - a.percent),
        qualitative: [...qualitative],
    };
}

export type Analysis = ReturnType<typeof analyze>;
