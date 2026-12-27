import { describe, expect, it } from "vitest";
import { garnishModels } from "../core/garnish";
import { recordSteps, reviseSteps, stepText } from "../core/recording";
import { defaultMix, mixOf, withWater } from "../core/lab";
import { apply, setup, type Job } from "../core/engine";
import { analyze, bottle, colorOf, dose, substitute, type Formula, type Step, type Material } from "../core/recipe";

const materials = [
    {
        id: 1,
        name: "Gin",
        color: "#fff",
        strength: 40,
        zh: { name: "金酒", flavor: ["草本香"] },
        prices: [
            { price_category: { id: 1 }, amount: 750, units: "ml", price: { price: 150 } },
            { price_category: { id: 1 }, amount: 25, units: "cl", price: { price: 40 } },
            { price_category: { id: 2 }, amount: 75, units: "cl", price: { price: 200 } },
        ],
    },
    { id: 2, name: "Lime juice", color: "#bcde35", strength: 0, zh: { name: "青柠汁", flavor: ["酸味", "果香"] } },
    { id: 3, name: "Lemon juice", color: "#fee8a4", strength: 0, zh: { name: "柠檬汁", flavor: ["酸味", "果香"] } },
    { id: 4, name: "Mint", strength: 0, zh: { name: "薄荷", flavor: ["薄荷"] } },
    { id: 5, name: "Branded gin", strength: 0, zh: { strength_unverified: true } },
    { id: 6, name: "Soda water", strength: 0, zh: { vessel: "soda" } },
] as Material[];
const stock = new Map(materials.map((x) => [x.id, x]));
it("recalls measured water including zero while preserving the usual bar method", () => {
    const formula = {
        name: "Measured dilution",
        tools: [] as string[],
        steps: [] as Step[],
        method: { id: 1, name: "Shake", description: null, dilution_percentage: 25 },
        ingredients: [{ sort: 1, amount: 60, units: "ml", ingredient: { ...materials[0]!, slug: "gin" } }],
    } as Formula;
    expect(mixOf(formula).water).toBe(15);
    expect(mixOf({ ...formula, practice_water_ml: 0 }).water).toBe(0);
    const recalled = mixOf({ ...formula, practice_water_ml: 18.5 });
    expect(recalled.water).toBe(18.5);
    expect(recalled.method!.dilution_percentage).toBe(25);
});
const parts = [dose(1, 1.5, "oz"), dose(2, 3, "cl")];
const performance: Job[] = [
    { action: "measure", to: "jigger", part: parts[0], tool: "jigger" },
    { action: "transfer", from: "jigger", to: "shaker" },
    { action: "pour", to: "shaker", part: parts[1] },
    { action: "ice", to: "shaker", ice: "cube" },
    { action: "shake", to: "shaker", seconds: 10.45, tool: "boston" },
    { action: "doubleStrain", from: "shaker", to: "glass", tool: "fine" },
];

describe("recipe laboratory", () => {
    it("uses the same unit convention and includes meltwater in alcohol and flavor coverage", () => {
        const water = withWater(parts, 20);
        const summary = analyze(parts, water, stock, 1);
        expect(summary).toMatchObject({ base: 75, water: 15, total: 90, ethanol: 18, abv: 20 });
        expect(summary.flavors).toContainEqual({ name: "草本香", percent: 50 });
        expect(summary.flavors).toContainEqual({ name: "酸味", percent: 33.33 });
    });
    it("converts volume units for the lowest offer in the selected category, reporting partial totals", () => {
        expect(analyze(parts, 0, stock, 1)).toMatchObject({ cost: 7.2, missingPrices: 1 });
        expect(analyze(parts, 0, stock, 2).cost).toBe(12);
        expect(analyze(parts, 0, stock).cost).toBeNull();
    });
    it("distinguishes zero alcohol, unverified strength and solids without a conversion", () => {
        expect(analyze([parts[1]!], 0, stock).abv).toBe(0);
        expect(analyze([dose(5, 30, "ml")], 0, stock)).toMatchObject({ abv: null, ethanol: null, uncertain: true });
        const notes = analyze([dose(4, 4, "leaves")], 0, stock);
        expect(notes.qualitative).toContain("薄荷");
        expect(notes.unknownUnits).toHaveLength(1);
        expect(notes.flavors).toHaveLength(0);
    });
    it("reads both short hex codes and explicitly marked estimated colors", () => {
        expect(bottle(materials[0]!).color).toBe("#ffffff");
        expect(bottle({ ...materials[0]!, zh: { ...materials[0]!.zh!, estimated_color: "#a95c1d" } }).color).toBe("#a95c1d");
    });
    it("preserves the pure tint, lets clear spirits transmit light and never invents coffee volume", () => {
        const dark = { ...materials[0]!, id: 7, color: "#1a0d0a" };
        const palette = new Map(stock).set(7, dark);
        const gin = dose(1, 50, "ml");
        const coffee = dose(7, 30, "ml");
        const clear = colorOf([gin], 0, palette);
        expect(clear.opacity).toBeLessThan(0.2);
        expect(colorOf([coffee], 0, palette).color).toBe(dark.color);
        expect(colorOf([gin, dose(7, 1, "strong")], 0, palette)).toEqual(clear);
        const tinted = colorOf([gin, coffee], 0, palette);
        expect(tinted.opacity).toBeGreaterThan(clear.opacity);
        expect(tinted).toEqual(colorOf([coffee, gin], 0, palette));
        expect(colorOf([gin, coffee], 20, palette).opacity).toBeLessThan(tinted.opacity);
    });
    it("models the haze of a measured milk or cream dose without assigning it to a creamy tasting note", () => {
        const plain = { ...materials[0]!, id: 7, catalog_id: "milk", color: "#ffffff", strength: 0 };
        const note = { ...plain, id: 8, catalog_id: "liqueur", zh: { ...materials[0]!.zh!, flavor: ["奶油质感"] } };
        const palette = new Map(stock).set(7, plain).set(8, note);
        const gin = dose(1, 90, "ml");
        const cloudy = analyze([gin, dose(7, 10, "ml")], 0, palette);
        const clear = analyze([gin, dose(8, 10, "ml")], 0, palette);
        expect(cloudy.opacity).toBeGreaterThan(clear.opacity + 0.35);
        expect(cloudy.total).toBe(100);
        expect(cloudy.abv).toBe(clear.abv);
        expect(cloudy.ethanol).toBe(clear.ethanol);
        expect(analyze([gin, dose(7, 10, "ml")], 100, palette).opacity).toBeLessThan(cloudy.opacity);
        expect(colorOf([gin, dose(7, 1, "hand-whipped")], 0, palette)).toEqual(colorOf([gin], 0, palette));
    });
    it("applies the amount and unit specified by the recipe's substitute", () => {
        const p = { ...parts[1]!, alternatives: [{ ingredient: { ...materials[2]!, slug: "lemon-juice" }, amount: 25, units: "ml", amount_max: 30, in_bar_shelf: true }] };
        expect(substitute(p, materials[2]!)).toMatchObject({ id: 3, amount: 25, units: "ml", amountMax: 30, ml: 25 });
    });
});

describe("executable saved sequences", () => {
    const mix = { ...defaultMix(null), parts, steps: recordSteps(performance, parts, stock)! };
    it("stores the actual double straining sequence and duration", () => {
        expect(mix.steps.map((s) => s.action)).toEqual([...performance.map((j) => j.action), "finish"]);
        expect(mix.steps[3]).toMatchObject({ ice_kind: "cube", ice_ml: 27 });
        expect(mix.steps[4]).toMatchObject({ target: "shaker", duration: 10.45 });
        expect(mix.steps[5]).toMatchObject({ source: "shaker", target: "glass" });
    });
    it("revises the right ingredient and preserves the working order and original plan", () => {
        const steps = reviseSteps(mix, [dose(1, 30, "ml"), dose(3, 25, "ml")], stock)!;
        expect(steps[0]).toMatchObject({ amount: 30, units: "ml" });
        expect(stepText(steps)).toContain("25 毫升 柠檬汁");
        expect(stepText(steps)).not.toContain("青柠汁");
        expect(mix.steps[2]!.ingredient_id).toBe(2);
        expect(steps[5]!.action).toBe("doubleStrain");
    });
    it("does not conserve incompatible steps on changed technique, volume or carbonation", () => {
        expect(reviseSteps(mix, [parts[0]!], stock)).toBeUndefined();
        expect(reviseSteps(mix, [dose(1, 70, "ml"), parts[1]!], stock)).toBeUndefined();
        expect(reviseSteps(mix, [parts[0]!, dose(6, 30, "ml")], stock)).toBeUndefined();
        expect(recordSteps(performance, [dose(1, 0.5, "oz"), parts[1]!], stock)).toBeUndefined();
    });
});
describe("garnish interpretation", () => {
    it.each([
        ["任选青柠、柠檬、黄瓜、薄荷、橙皮、杜松子、血橙片或迷迭香。", ["lime"]],
        ["橙片或橙皮，再配一颗鸡尾酒樱桃。", ["orange", "cherry"]],
        ["orange twist (expressed and discarded), cherry", ["cherry"]],
        ["用喷雾器在泡沫上喷芳香苦精，再将柠檬片和路萨朵樱桃串成帆形。", ["bitters", "lemon", "cherry"]],
        ["Pineapple wedge with mint", ["pineapple", "mint"]],
        ["freshly grated cinnamon", ["powder"]],
        ["a cinnamon stick", ["cinnamon"]],
        ["表面点几振阿马戈或安格斯图拉苦精增香。", ["bitters"]],
    ])("selects the intended objects in %s", (text, expected) => expect(garnishModels(text as string)).toEqual(expected));
    it("holds all garnishes on the glass while citrus oils do not add a garnish", () => {
        const oils = apply(setup(200), { action: "express", to: "glass", garnish: "orange" }, stock).state!;
        expect(oils.cups.glass.garnish).toHaveLength(0);
        const decorated = apply(oils, { action: "garnish", to: "glass", garnish: "cherry", extraGarnish: ["lemon"] }, stock).state!;
        expect(decorated.cups.glass.garnish).toEqual(["cherry", "lemon"]);
    });
});
