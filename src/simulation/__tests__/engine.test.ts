import { describe, expect, it } from "vitest";
import { iceVolume } from "../core/ice";
import { apply, aggregate, contents, cueFor, dilution, preparedDrink, setup, space, viewAll, volume, vessels, type Bench, type Job } from "../core/engine";
import { analyze, dose, type Material } from "../core/recipe";
import { addStep, fittedGlass, glassOf, jobFor, replay } from "../core/plan";
import type { Formula, Step } from "../core/recipe";

const items: Material[] = [
    { id: 1, catalog_id: "gin", name: "Gin", units: "ml", color: "#fefefe", strength: 40, zh: { vessel: "spirit", flavor: ["草本香"] } },
    { id: 2, catalog_id: "lime-juice", name: "Lime juice", units: "ml", color: "#aed144", strength: 0, zh: { vessel: "juice", flavor: ["酸味", "果香"] } },
    { id: 3, catalog_id: "tonic", name: "Tonic water", units: "ml", color: "#ffffff", strength: 0, zh: { vessel: "soda", flavor: ["气泡"] } },
    { id: 4, catalog_id: "mint", name: "Mint", units: "leaves", color: "#17803c", strength: 0, zh: { vessel: "solid", flavor: ["薄荷"] } },
];
const stock = new Map(items.map((x) => [x.id, x]));
const pour = (ml: number, to: Job["to"] = "glass", id = 1): Job => ({ action: "pour", part: dose(id, ml, "ml"), to });
function run(input: Bench, ...jobs: Job[]) {
    return jobs.reduce((s, j) => {
        const result = apply(s, j, stock);
        if (!result.state) throw Error(j.action + "/" + result.issue);
        return result.state;
    }, input);
}
const total = (b: Bench) => vessels.reduce((a, k) => a + volume(b.cups[k]) + iceVolume(b.cups[k].ice), 0);
const ethanol = (b: Bench) => vessels.reduce((a, k) => a + analyze(contents(b.cups[k]), 0, stock).ethanol!, 0);
const measure: Job = { action: "measure", to: "jigger", part: dose(1, 45, "ml") };

describe("dispense, move and serve", () => {
    it("transfers a measured portion, updates both levels and leaves undo frames intact", () => {
        const empty = setup(150),
            measured = run(empty, measure);
        expect(measured.cups.jigger.capacity).toBe(60);
        expect(volume(empty.cups.jigger)).toBe(0);
        const mixed = run(measured, { action: "transfer", from: "jigger", to: "shaker" });
        expect(viewAll(measured, stock).jigger.ml).toBe(45);
        const view = viewAll(mixed, stock);
        expect(view.jigger.ml).toBe(0);
        expect(view.shaker.ml).toBe(45);
        expect(ethanol(mixed)).toBe(18);
    });
    it("limits incoming liquid and reports discarded volume", () => {
        const r = apply(setup(30), pour(88), stock);
        expect(r).toMatchObject({ moved: 30, overflow: 58 });
        expect(contents(r.state!.cups.glass)[0]!.ml).toBe(30);
        expect(contents(r.state!.cups.glass)[0]!.amount).toBeCloseTo(30, 10);
        expect(apply(r.state!, pour(1), stock).issue).toBe("full");
    });
    it("retains excess liquid in a finite source and stops at the destination rim", () => {
        const shaker = run(setup(55), pour(60, "shaker"), pour(40, "shaker", 2));
        const r = apply(shaker, { action: "transfer", from: "shaker", to: "glass" }, stock);
        expect(r).toMatchObject({ moved: 55, overflow: 45 });
        expect(volume(r.state!.cups.shaker)).toBeCloseTo(45);
        expect(contents(r.state!.cups.glass).map((p) => p.ml)).toEqual([33, 22]);
        expect(ethanol(r.state!)).toBeCloseTo(24);
        expect(total(r.state!)).toBeCloseTo(100);
    });
    it("does not swap or mutate the original layer when only some of it is poured", () => {
        const a = run(setup(200), pour(30, "mixing"), { ...pour(10, "mixing", 2), action: "layer" });
        const b = run(a, { action: "transfer", from: "mixing", to: "glass", limit: 4 });
        expect(contents(b.cups.glass)).toMatchObject([dose(2, 4, "ml")]);
        expect(contents(a.cups.mixing).map((p) => p.ml)).toEqual([30, 10]);
        expect(contents(b.cups.mixing).map((p) => p.ml)).toEqual([30, 6]);
        expect(total(b)).toBe(40);
        const c = run(b, { action: "stir", to: "mixing" });
        expect(viewAll(c, stock).mixing.layers).toHaveLength(1);
        expect(viewAll(c, stock).mixing.color).not.toBe(items[0]!.color);
    });
    it("carries ice with a direct transfer, leaving ice behind for a strain", () => {
        const mixed = run(setup(280), pour(80, "shaker"), { action: "ice", to: "shaker", ice: "cube" }, { action: "shake", to: "shaker" });
        expect(iceVolume(mixed.cups.shaker.ice)).toBeGreaterThan(0);
        expect(iceVolume(run(mixed, { action: "transfer", from: "shaker", to: "glass" }).cups.glass.ice)).toBe(iceVolume(mixed.cups.shaker.ice));
        for (const action of ["strain", "doubleStrain"] as const) {
            const result = run(mixed, { action, to: "glass", from: "shaker" });
            expect(iceVolume(result.cups.glass.ice)).toBe(0);
            expect(iceVolume(result.cups.shaker.ice)).toBe(iceVolume(mixed.cups.shaker.ice));
            expect(ethanol(result)).toBeCloseTo(32);
            expect(total(result)).toBeCloseTo(107);
            expect(dilution(result.cups.glass)).toBeCloseTo(20);
        }
    });
    it("conserves each original component under rapid successive partial transfers", () => {
        let s = run(setup(314), pour(84, "shaker"), pour(100, "shaker", 2), { action: "ice", to: "shaker", ice: "crushed" });
        const current = total(s);
        for (let i = 0; i < 250; i++) {
            const limit = ((i % 31) + 1) / 4;
            s = run(s, { action: "transfer", from: "shaker", to: "mixing", limit }, { action: "transfer", from: "mixing", to: "shaker" });
            expect(contents(s.cups.shaker)).toHaveLength(2);
            expect(total(s)).toBeCloseTo(current, 8);
            expect(ethanol(s)).toBeCloseTo(33.6, 8);
            expect(space(s.cups.shaker)).toBeGreaterThan(0);
        }
        expect(aggregate(contents(s.cups.shaker))[0]!.amount).toBeCloseTo(84);
    });
    it("rejects an empty drink and locks the finished state until undo", () => {
        expect(apply(setup(90), { action: "finish", to: "glass" }, stock).issue).toBe("noDrink");
        const final = run(setup(90), pour(25), { action: "finish", to: "glass" });
        expect(final.finished).toBe(true);
        expect(apply(final, pour(5), stock).issue).toBe("finished");
        expect(total(setup(90))).toBe(0);
    });
});

describe("techniques and physical constraints", () => {
    it("uses the bar's build dilution for a final stir in the serving glass", () => {
        const steps: Step[] = [];
        addStep(steps, "ice", "glass", "加冰");
        steps[0]!.ice_ml = 189;
        addStep(steps, "pour", "glass", "加入金酒", dose(1, 60, "ml"));
        addStep(steps, "top", "glass", "加入汤力水", dose(3, 120, "ml"));
        addStep(steps, "stir", "glass", "轻搅");
        const d = { name: "Gin and tonic", method: { id: 1, name: "Build", dilution_percentage: 10, zh: { model: "build" } }, steps } as Formula;
        const glass = replay(d, stock, 450).bench.cups.glass;
        expect(volume(glass)).toBeCloseTo(198);
        expect(iceVolume(glass.ice)).toBeCloseTo(171);
        steps[3]!.target = "mixing";
        expect(jobFor(d, 3).dilution).toBeUndefined();
    });
    it("pre-chills a glass and keeps rim and garnish through service", () => {
        const empty = run(setup(200), { action: "chill", to: "glass" }, { action: "rim", to: "glass", rim: "salt", rimFraction: 0.5 });
        const done = run(empty, pour(75), { action: "express", to: "glass", garnish: "orange" }, { action: "garnish", to: "glass", garnish: "cherry" });
        expect(viewAll(done, stock).glass).toMatchObject({ chilled: true, rim: "salt", rimFraction: 0.5, garnish: ["cherry"] });
        expect(done.cups.glass.zest).toBe("orange");
        expect(done.cups.glass.temperature).toBeLessThan(20);
        expect(apply(done, { action: "rim", to: "glass" }, stock).issue).toBe("rimFirst");
    });
    it("dry shakes only without ice and makes more foam than a wet shake", () => {
        const base = run(setup(120), pour(40, "shaker"));
        expect(apply(base, { action: "shake", to: "shaker" }, stock).issue).toBe("noIce");
        const dry = run(base, { action: "dryShake", to: "shaker" });
        expect(dilution(dry.cups.shaker)).toBe(0);
        const iced = run(base, { action: "ice", to: "shaker" });
        expect(apply(iced, { action: "dryShake", to: "shaker" }, stock).issue).toBe("dryWithIce");
        const wet = run(iced, { action: "shake", to: "shaker" });
        expect(wet.cups.shaker.foam).toBeLessThan(dry.cups.shaker.foam);
        expect(wet.cups.shaker.temperature).toBeLessThan(iced.cups.shaker.temperature);
        const reversed = run(
            wet,
            { action: "doubleStrain", from: "shaker", to: "mixing" },
            { action: "transfer", from: "mixing", to: "shaker", drainIce: true },
            { action: "dryShake", to: "shaker" },
        );
        expect(iceVolume(reversed.cups.shaker.ice)).toBe(0);
        expect(reversed.cups.shaker.foam).toBe(1);
        expect(viewAll(reversed, stock).shaker.ml).toBeCloseTo(volume(wet.cups.shaker));
    });
    it("stirs to cool the liquid, converts solid ice to water without creating alcohol", () => {
        const cold = run(setup(170), pour(75, "mixing"), { action: "ice", to: "mixing", ice: "sphere" });
        const quick = run(cold, { action: "stir", to: "mixing", seconds: 2 });
        const stirred = run(cold, { action: "stir", to: "mixing", seconds: 10 });
        expect(dilution(stirred.cups.mixing)).toBeGreaterThan(dilution(quick.cups.mixing));
        expect(stirred.cups.mixing.temperature).toBeLessThan(quick.cups.mixing.temperature);
        expect(total(stirred)).toBeCloseTo(total(cold));
        expect(ethanol(stirred)).toBeCloseTo(30);
    });
    it("distinguishes solids and slush without inventing liquid for counted mint leaves", () => {
        const raw = run(setup(150), { action: "pour", to: "glass", part: dose(4, 6, "leaves") });
        const crushed = run(raw, { action: "muddle", to: "glass" });
        expect(viewAll(crushed, stock).glass.solids?.[0]?.name).toBe("Mint");
        expect(crushed.cups.glass.crushed).toBe(true);
        expect(volume(crushed.cups.glass)).toBe(0);
        const blended = run(crushed, pour(50, "blender", 2), { action: "ice", to: "blender" }, { action: "blend", to: "blender" });
        expect(viewAll(blended, stock).blender).toMatchObject({ crushed: true, ice: "crushed" });
    });
    it("reads carbonation from the recipe-specific ingredient note", () => {
        const wine = { ...items[0]!, name: "Rosé wine", catalog_id: "rose-wine" };
        const steps: Step[] = [];
        addStep(steps, "pour", "shaker", "倒入桃红葡萄酒", dose(wine.id, 60, "ml"));
        addStep(steps, "ice", "shaker", "加冰");
        addStep(steps, "shake", "shaker", "摇和");
        const drink = {
            name: "Sparkling rosé",
            ingredients: [{ sort: 1, ingredient: { ...wine, slug: "rose-wine" }, amount: 60, units: "ml", note: "Sparkling" }],
            steps,
        } as Formula;
        const { bench, issues } = replay(drink, new Map([[wine.id, wine]]), 200);
        expect(issues).toEqual([{ index: 2, issue: "carbonated" }]);
        expect(bench.cups.shaker.bubbles).toBeGreaterThan(0);
    });
    it("prevents pressure-building operations on carbonated ingredients, including laboratory drafts", () => {
        const a = run(setup(165), { ...pour(70, "shaker", 3), action: "top" });
        expect(apply(a, { action: "dryShake", to: "shaker" }, stock).issue).toBe("carbonated");
        const b = setup(200);
        b.cups.glass = preparedDrink(200, [dose(1, 10, "ml"), dose(3, 40, "ml")], 10, stock, false);
        expect(volume(b.cups.glass)).toBe(60);
        expect(b.cups.glass.bubbles).toBeCloseTo(40 / 60);
        const filled = run(b, { action: "transfer", from: "glass", to: "blender" });
        expect(apply(filled, { action: "blend", to: "blender" }, stock).issue).toBe("carbonated");
    });
    it("retains extracted ingredients but separates whole leaves and fine pulp from the drink", () => {
        const mint = { action: "pour", to: "shaker", part: dose(4, 6, "leaves") } as const;
        const leaves = run(setup(200), mint, pour(55, "shaker"));
        const mashed = run(leaves, { action: "muddle", to: "shaker" });
        const filter = { action: "strain", from: "shaker", to: "glass" } as const;
        expect(viewAll(run(leaves, filter), stock).glass.solids).toHaveLength(0);
        const coarse = run(mashed, filter);
        expect(viewAll(coarse, stock).glass).toMatchObject({ crushed: true, solids: [{ name: "Mint" }] });
        const fine = run(mashed, { ...filter, action: "doubleStrain" });
        expect(viewAll(fine, stock).glass.solids).toHaveLength(0);
        expect(contents(fine.cups.glass).find((p) => p.id === 4)?.amount).toBe(6);
        expect(ethanol(fine)).toBe(ethanol(leaves));
        expect(total(fine)).toBe(total(leaves));
        expect(viewAll(run(fine, { ...mint, to: "glass" }), stock).glass.solids).toHaveLength(1);
        expect(viewAll(leaves, stock).shaker.solids).toHaveLength(1);
    });
    it("keeps working ice separate from meltwater during a guided shake and strain", () => {
        const steps: Step[] = [];
        addStep(steps, "ice", "shaker", "向摇酒壶加冰");
        Object.assign(steps[0]!, { ice_ml: 108, ice_kind: "cube" });
        addStep(steps, "pour", "shaker", "加入基底", dose(1, 110, "ml"));
        addStep(steps, "shake", "shaker", "摇和");
        addStep(steps, "strain", "glass", "滤入成品杯", undefined, null, "shaker");
        addStep(steps, "finish", "glass", "完成");
        const drink = { name: "Working ice", techniques: ["shake", "strain"], steps } as Formula;
        expect(jobFor(drink, 0).iceMl).toBe(108);
        const { bench, issues } = replay(drink, stock, 190);
        expect(issues).toEqual([]);
        expect(iceVolume(bench.cups.shaker.ice)).toBeCloseTo(80.5);
        expect(iceVolume(bench.cups.glass.ice)).toBe(0);
        expect(dilution(bench.cups.glass)).toBeCloseTo(27.5);
        expect(volume(bench.cups.glass)).toBeCloseTo(137.5);
        expect(total(bench)).toBeCloseTo(218);
        expect(ethanol(bench)).toBeCloseTo(44);
        expect(bench.cups.glass.temperature).toBeLessThan(5);
    });
    it("treats a large block as one piece and keeps explicit crushed ice in recipe units", () => {
        const block = { action: "ice", to: "glass", ice: "block" } as const;
        expect(apply(setup(64), block, stock).issue).toBe("tooLarge");
        expect(iceVolume(run(setup(80), block).cups.glass.ice)).toBe(65);
        const steps: Step[] = [];
        addStep(steps, "ice", "blender", "加入一杯碎冰", dose(4, 1, "cup"), "Ice scoop");
        const j = jobFor({ name: "Crushed ice", steps } as Formula, 0);
        expect(j).toMatchObject({ ice: "crushed", iceMl: 240, part: { amount: 1, units: "cup", ml: 0 } });
        expect(total(run(setup(200), j))).toBe(240);
    });
    it("keeps blended ice in the measured displacement and separate from the topping", () => {
        const blended = run(setup(590), pour(130, "blender"), { action: "ice", to: "blender", iceMl: 162 }, { action: "blend", to: "blender" });
        expect(total(blended)).toBeCloseTo(292);
        expect(viewAll(blended, stock).blender).toMatchObject({ ml: 162.5, slushMl: 129.5, iceMl: 129.5 });
        const served = run(blended, { action: "transfer", from: "blender", to: "glass" });
        expect(total(served)).toBeCloseTo(total(blended));
        expect(served.cups.blender.slushMl).toBe(0);
        expect(served.cups.glass.slushMl).toBeCloseTo(129.5);
        const topped = run(served, { action: "ice", to: "glass", ice: "crushed" });
        expect(topped.cups.glass.slushMl / topped.cups.glass.ice.crushed!).toBeCloseTo(129.5 / (129.5 + 45));
        expect(total(topped)).toBeCloseTo(337);
        const drained = run(topped, { action: "emptyIce", to: "glass" });
        expect(viewAll(drained, stock).glass).toMatchObject({ slushMl: 0, iceMl: 0 });
    });
    it("retains suspended ice when filtered and transfers only what fits", () => {
        const blended = run(setup(80), pour(50, "blender"), { action: "ice", to: "blender", iceMl: 100 }, { action: "blend", to: "blender" });
        const strained = run(blended, { action: "strain", from: "blender", to: "glass" });
        expect(strained.cups.glass.slushMl).toBe(0);
        expect(strained.cups.blender.slushMl).toBeCloseTo(87.5);
        const poured = run(blended, { action: "transfer", from: "blender", to: "glass" });
        expect(poured.cups.glass.slushMl).toBeCloseTo(17.5);
        expect(poured.cups.blender.slushMl).toBeCloseTo(70);
        expect(total(poured)).toBeCloseTo(150);
        expect(total(strained)).toBeCloseTo(150);
    });
    it("keeps four types of ice until they melt or are blended, without altering the prior state", () => {
        const a = run(setup(600), { action: "ice", to: "glass", ice: "block" }, { action: "ice", to: "glass", ice: "crushed" });
        expect(viewAll(a, stock).glass).toMatchObject({ ice: "block", iceMl: 110, iceMix: { block: 65, crushed: 45 } });
        const b = run(a, { action: "ice", to: "glass", ice: "sphere" }, { action: "ice", to: "glass", ice: "cube" }, pour(150));
        expect(iceVolume(b.cups.glass.ice)).toBeCloseTo(215 - 150 * 0.032);
        expect(Object.keys(b.cups.glass.ice)).toHaveLength(4);
        expect(b.cups.glass.ice.block! / b.cups.glass.ice.crushed!).toBeCloseTo(65 / 45);
        const c = run(b, { action: "transfer", from: "glass", to: "blender" }, { action: "blend", to: "blender" });
        expect(iceVolume(c.cups.glass.ice)).toBe(0);
        expect(Object.keys(c.cups.blender.ice)).toEqual(["crushed"]);
        expect(total(c)).toBeCloseTo(365);
        expect(a.cups.glass.ice).toEqual({ block: 65, crushed: 45 });
    });
    it("leaves a large ice block in the source when only small ice fits", () => {
        const a = run(setup(120), pour(90, "shaker"), { action: "ice", to: "shaker", ice: "block" }, { action: "ice", to: "shaker", ice: "crushed" });
        const transfer = apply(a, { action: "transfer", from: "shaker", to: "glass" }, stock);
        const b = transfer.state!;
        expect(b.cups.glass.ice.block).toBeUndefined();
        expect(b.cups.glass.ice.crushed).toBeGreaterThan(0);
        expect(b.cups.shaker.ice.block).toBeCloseTo(a.cups.shaker.ice.block!);
        expect(transfer).toMatchObject({ overflow: 80 });
        expect(total(a)).toBeCloseTo(total(b));
    });
    it("limits ice and handles a large sphere", () => {
        const state = run(setup(60), pour(45));
        expect(apply(state, { action: "ice", to: "glass", ice: "sphere" }, stock).issue).toBe("tooLarge");
        const ice = apply(state, { action: "ice", to: "glass", ice: "crushed" }, stock);
        expect(ice).toMatchObject({ overflow: 30 });
        expect(space(ice.state!.cups.glass)).toBeCloseTo(0);
        expect(iceVolume(run(ice.state!, { action: "emptyIce", to: "glass" }).cups.glass.ice)).toBe(0);
    });
    it.each([0, -1, NaN, Infinity])("rejects an invalid amount %s", (ml) => {
        expect(apply(setup(40), pour(ml), stock).issue).toBe("badAmount");
    });
    it.each([
        [{ action: "transfer", to: "glass", from: "glass" }, "source"],
        [{ action: "transfer", to: "glass", from: "jigger" }, "empty"],
        [{ action: "blend", to: "glass" }, "target"],
        [{ action: "ice", to: "jigger" }, "target"],
        [{ action: "pour", to: "glass" }, "pickMaterial"],
        [{ action: "emptyIce", to: "glass" }, "noIceToRemove"],
    ] as const)("reports invalid operations %j", (j, reason) => {
        expect(apply(setup(180), j, stock).issue).toBe(reason);
    });
    it("pours a strained base onto a separate layer when the recipe calls for a float", () => {
        const steps: Step[] = [];
        addStep(steps, "pour", "mixing", "倒入金酒", dose(1, 30, "ml"));
        addStep(steps, "top", "glass", "倒入汤力水", dose(3, 90, "ml"));
        addStep(steps, "strain", "glass", "过滤", undefined, null, "mixing");
        addStep(steps, "finish", "glass", "完成");
        const drink = { name: "Gin float", techniques: ["layer", "strain"], steps } as Formula;
        const { bench, issues } = replay(drink, stock, 200);
        expect(issues).toEqual([]);
        expect(viewAll(bench, stock).glass.layers?.map((layer) => layer.ml)).toEqual([90, 30]);
        expect(volume(bench.cups.mixing)).toBe(0);
        const regular = replay({ ...drink, techniques: ["strain"] }, stock, 200);
        expect(regular.bench.cups.glass.layers).toHaveLength(1);
    });
    it("maintains a real cue for each supported action", () => {
        expect(cueFor(measure, 17)).toMatchObject({ id: 17, from: "bottle", to: "jigger", action: "measure" });
        expect(cueFor({ action: "strain", from: "shaker", to: "glass" }, 18)?.from).toBe("shaker");
        expect(cueFor({ action: "emptyIce", to: "mixing" }, 19)).toBeUndefined();
    });
    it("adjusts glass capacity without changing the authored amount", () => {
        const drink = {
            glass: { zh: { model: "shot" } },
            steps: [
                { action: "pour", ingredient_id: 1, amount: 600, units: "ml", target: "glass" },
                { action: "finish", target: "glass" },
            ],
        } as Formula;
        const model = fittedGlass(drink, stock);
        expect(model.capacity).toBeGreaterThanOrEqual(600);
        expect(model.model).not.toBe("shot");
        expect(replay(drink, stock, model.capacity).issues).toEqual([]);
        expect(replay(drink, stock, glassOf("shot").capacity).issues[0]?.issue).toBe("overflow");
        expect(drink.steps[0]!.amount).toBe(600);
    });
});
