import { describe, expect, it } from "vitest";
import { apply, contents, dilution, preparedDrink, setup, viewOf, volume, type Bench, type Job } from "../core/engine";
import { analyze, colorOf, dose, type Material } from "../core/recipe";

const materials: Material[] = [
    { id: 1, units: "ml", name: "Orange juice", catalog_id: "orange-juice", color: "#ff9518", strength: 0, zh: { vessel: "juice" } },
    { id: 2, units: "ml", name: "Grenadine", catalog_id: "grenadine-syrup", color: "#bb0014", strength: 0, zh: { vessel: "syrup" } },
    { id: 3, units: "ml", name: "Gin", catalog_id: "gin", color: "#fff", strength: 40, zh: { vessel: "spirit" } },
    { id: 4, units: "ml", name: "Crème de violette", catalog_id: "creme-de-violette", color: "#8666b2", strength: 20, zh: { vessel: "liqueur" } },
    { id: 5, units: "ml", name: "Espresso", catalog_id: "espresso", color: "#743c0e", strength: 0, zh: { vessel: "other" } },
];
const stock = new Map(materials.map((m) => [m.id, m]));
const portion = (id: number, ml: number) => dose(id, ml, "ml");
const pour = (id: number, ml: number): Job => ({ action: "pour", to: "glass", part: portion(id, ml) });
const run = (state: Bench, ...jobs: Job[]) => jobs.reduce((b, job) => apply(b, job, stock).state!, state);
const view = (b: Bench) => viewOf(b.cups.glass, stock);
const channels = (hex: string) => [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));

describe("drink appearance", () => {
    it("tints a clear base with a barspoon of violet, following the dose and custom swatches", () => {
        const gin = portion(3, 60);
        const violet = portion(4, 5);
        const drink = analyze([gin, violet], 5, stock);
        const [r, g, b] = channels(drink.color);
        expect(b).toBeGreaterThan(r!);
        expect(r).toBeGreaterThan(g! + 20);
        expect(drink.total).toBe(70);
        expect(drink.ethanol).toBe(25);
        expect(channels(colorOf([gin, portion(4, 1)], 5, stock).color)[1]).toBeGreaterThan(g!);
        const custom = new Map(stock).set(4, { ...stock.get(4)!, color: "#c3d4e5" });
        expect(colorOf([violet], 0, custom).color).toBe("#c3d4e5");
    });
    it("shows a finishing drizzle after a jigger transfer and dissolves it on stirring", () => {
        const base = run(setup(200), pour(3, 45), pour(1, 90));
        const poured = run(base, { action: "measure", to: "jigger", part: portion(2, 15) }, { action: "transfer", from: "jigger", to: "glass" });
        const result = view(poured);
        expect(result.layers).toHaveLength(1);
        expect(result.gradient).toEqual({ top: view(base).color, bottom: colorOf([portion(2, 15)], 0, stock).color, fraction: 0.1 });
        const stirred = run(poured, { action: "stir", to: "glass" });
        expect(view(stirred).gradient).toBeUndefined();
        expect(view(stirred).color).toBe(result.color);
        expect(view(poured)).toEqual(result);
        expect(view(stirred).ml).toBe(150);
        expect(view(run(base, pour(2, 15))).gradient).toEqual(result.gradient);
        expect(view(run(setup(200), pour(2, 15), pour(1, 90))).gradient).toBeUndefined();
    });
    it("keeps deliberate layers distinct from diffuse gradients when a draft includes melt", () => {
        const parts = [portion(2, 10), portion(1, 20), portion(3, 30)];
        const glass = preparedDrink(100, parts, 12, stock, true);
        const result = viewOf(glass, stock);
        expect(result.layers?.map((item) => item.ml)).toEqual([12, 24, 36]);
        expect(result.gradient).toBeUndefined();
        expect(volume(glass)).toBe(72);
        expect(dilution(glass)).toBe(12);
        expect(analyze(contents(glass), dilution(glass), stock).ethanol).toBe(12);
        const mixed = preparedDrink(100, parts, 12, stock, false);
        expect(mixed.temperature).toBeCloseTo(glass.temperature);
        expect(viewOf(mixed, stock).layers).toHaveLength(1);
        expect(viewOf(mixed, stock).color).toBe(result.color);
    });
    it("strengthens a crema only after agitation without adding any liquid for unknown units", () => {
        const before = run(setup(200), { ...pour(3, 45), to: "shaker" }, { action: "pour", to: "shaker", part: dose(5, 1, "strong") });
        expect(viewOf(before.cups.shaker, stock).foam).toBe(0);
        const shaken = run(before, { action: "ice", to: "shaker" }, { action: "shake", to: "shaker" });
        const result = viewOf(shaken.cups.shaker, stock);
        expect(result.foam).toBeGreaterThan(shaken.cups.shaker.foam);
        expect(result.ml).toBeCloseTo(45 + dilution(shaken.cups.shaker));
    });
});
