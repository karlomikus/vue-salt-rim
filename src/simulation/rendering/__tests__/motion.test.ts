import { expect, test, vi } from "vitest";
import { apply, setup, viewAll } from "@/simulation/core/engine";
import { dose, type Material } from "@/simulation/core/recipe";
import { looseIce, Motion, pourLeadMs } from "@/simulation/rendering/motion";
import { activeTool, aim, stations, usingPress, squeeze, markerLayout } from "@/simulation/rendering/interaction";
import { simpleLayout } from "@/simulation/rendering/simple";
import type { SceneProps, Action, VesselId } from "@/simulation/rendering/types";

function prepare(): SceneProps {
    const empty = (capacity: number) => ({ capacity, ml: 0, color: "#ddf0ef" });
    return { glass: "highball", target: "glass", vessels: { glass: empty(330), shaker: empty(750), jigger: empty(60), mixing: empty(600), blender: empty(1200) } };
}

test("slush is drawn as a suspension without duplicating the topping or losing the strained solids", () => {
    const glass = { ...prepare().vessels.glass, ml: 100, ice: "crushed" as const, iceMl: 90, slushMl: 90 };
    expect(looseIce(glass).iceMl).toBe(0);
    expect(looseIce({ ...glass, ml: 0 }).iceMl).toBe(90);
    expect(looseIce({ ...glass, iceMl: 162, iceMix: { crushed: 135, cube: 27 } })).toMatchObject({ iceMl: 72, iceMix: { crushed: 45, cube: 27 } });
});

test.each(["measure", "pour", "top"] as const)("%s uses the selected press for juice and returns it when finished", (action) => {
    const state = prepare();
    state.tool = "press";
    state.bottle = { name: "柠檬汁", kind: "juice", color: "#ecd02d" };
    const m = new Motion(state, vi.fn<(id: number) => void>());
    state.cue = { id: 1, action, from: "bottle", to: "glass" };
    m.change(state, 0);
    expect(usingPress(m.sample(150))).toBe(true);
    expect(squeeze(m.sample(750))).toBe(1);
    expect(usingPress(m.sample(1800))).toBe(false);
    state.bottle.kind = "spirit";
    state.cue.id = 2;
    m.change(state, 2000);
    expect(usingPress(m.sample(2750))).toBe(false);
});

test("renders both sides of a transfer at the same time without modifying the source", () => {
    const state = prepare();
    state.vessels.jigger.ml = 45;
    const done = vi.fn<(id: number) => void>(),
        m = new Motion(state, done);
    state.vessels.jigger.ml = 0;
    state.vessels.shaker.ml = 45;
    state.cue = { id: 11, from: "jigger", to: "shaker", action: "transfer" };
    m.change(state, 100);
    const f = m.sample(800);
    expect(f.flowing).toBe(1);
    expect(f.vessels.jigger.ml).toBeCloseTo(22.5, 0);
    expect(f.vessels.jigger.ml + f.vessels.shaker.ml).toBe(45);
    expect(state.vessels.shaker.ml).toBe(45);
    expect(m.sample(1600).active).toBe(false);
    m.sample(1800);
    expect(done).toHaveBeenCalledExactlyOnceWith(11);
});

test.each([
    [undefined, 0, 0, 65],
    [80, 0, 0, 80],
    [65, 275, 20, 20],
    [65, 310, 20, 20],
] as const)("ice preview shows the engine's displacement for %s ml over %s ml liquid and %s ml ice", (amount, ml, iceMl, expected) => {
    const state = prepare();
    const stock = new Map([[1, { id: 1, color: "#fff", name: "Gin" } as Material]]);
    const bench = setup(330);
    if (ml) bench.cups.glass.layers = [{ parts: [dose(1, ml, "ml")], water: 0 }];
    if (iceMl) bench.cups.glass.ice = { cube: iceMl };
    state.vessels = viewAll(bench, stock);
    state.ice = "block";
    const motion = new Motion(state, vi.fn<(id: number) => void>());
    const result = apply(bench, { action: "ice", to: "glass", ice: "block", iceMl: amount }, stock);
    expect(result.issue).toBe(expected === iceMl ? "tooLarge" : undefined);
    if (result.state) {
        const demo = viewAll(result.state, stock);
        state.cue = { id: 1, action: "ice", to: "glass", demo };
        motion.change(state, 0);
    }
    expect(motion.sample(1100).vessels.glass.iceMl).toBe(expected);
    expect(motion.sample(2100).vessels.glass.iceMl).toBe(iceMl);
    expect(state.vessels.glass.iceMl).toBe(iceMl);
});

test("an ice rehearsal adds chips at release only and leaves all pre-existing pieces intact", () => {
    const state = prepare();
    const existing = Object.freeze({ block: 65, cube: 27 });
    Object.assign(state.vessels.glass, { ml: 70, ice: "block", iceMl: 92, iceMix: existing });
    const motion = new Motion(state, vi.fn<(id: number) => void>());
    state.ice = "crushed";
    const demo = structuredClone(state.vessels);
    Object.assign(demo.glass, { iceMl: 137, iceMix: { ...existing, crushed: 45 } });
    state.cue = { id: 1, action: "ice", to: "glass", demo };
    motion.change(state, 0);
    expect(motion.sample(750).vessels.glass.iceMix).toEqual(existing);
    expect(motion.sample(860).vessels.glass).toMatchObject({ iceMl: 137, ice: "block", iceMix: { block: 65, cube: 27, crushed: 45 } });
    expect(motion.sample(1700).vessels.glass.iceMix).toEqual(existing);
    expect(state.vessels.glass.iceMix).toBe(existing);
});

test.each(["transfer", "strain", "doubleStrain"] as const)("%s rehearses retained or transferred mixed ice on a private copy", (action) => {
    const state = prepare();
    Object.assign(state.vessels.glass, { ice: "sphere", iceMl: 78 });
    Object.assign(state.vessels.shaker, { ml: 60, ice: "block", iceMl: 110, iceMix: Object.freeze({ block: 65, crushed: 45 }) });
    const motion = new Motion(state, vi.fn<(id: number) => void>());
    const demo = structuredClone(state.vessels);
    demo.glass.ml = 60;
    demo.shaker.ml = 0;
    if (action === "transfer") {
        Object.assign(demo.glass, { iceMl: 188, iceMix: { sphere: 78, block: 65, crushed: 45 } });
        Object.assign(demo.shaker, { iceMl: 0, iceMix: undefined });
    }
    state.cue = { id: 1, action, to: "glass", from: "shaker", demo };
    motion.change(state, 0);
    const halfway = motion.sample(1090).vessels;
    expect(halfway.glass.iceMl! + halfway.shaker.iceMl!).toBeCloseTo(188);
    const fraction = action === "transfer" ? halfway.glass.ml / 60 : 0;
    expect(halfway.glass.iceMix?.block ?? 0).toBeCloseTo(65 * fraction);
    expect(halfway.shaker.iceMix?.crushed).toBeCloseTo(45 * (1 - fraction));
    expect(halfway.glass.iceMl! - fraction * 110).toBeCloseTo(78);
    expect(motion.sample(1850).vessels.glass.iceMix).toEqual(action === "transfer" ? { block: 65, crushed: 45, sphere: 78 } : undefined);
    expect(motion.sample(3200).vessels.shaker.iceMl).toBe(110);
    expect(state.vessels.glass.iceMl).toBe(78);
});

test("melting mixed ice interpolates each type and resets the map when only one type remains", () => {
    const state = prepare();
    Object.assign(state.vessels.glass, { ml: 94, ice: "sphere", iceMl: 105, iceMix: { sphere: 78, cube: 27 } });
    const m = new Motion(state, vi.fn<(id: number) => void>());
    state.cue = { id: 1, action: "stir", to: "glass" };
    Object.assign(state.vessels.glass, { ml: 124, ice: "sphere", iceMl: 75, iceMix: undefined });
    m.change(state, 0);
    const partial = m.sample(880).vessels.glass;
    expect(partial.iceMix!.cube).toBeGreaterThan(0);
    expect(partial.iceMix!.cube! + partial.iceMix!.sphere!).toBeCloseTo(partial.iceMl!);
    expect(partial.ml + partial.iceMl!).toBeCloseTo(199);
    expect(m.sample(1900).vessels.glass.iceMix).toBeUndefined();
});

test.each(["measure", "pour", "top", "transfer", "layer", "ice", "chill", "rim", "garnish", "shake", "dryShake", "stir", "blend", "doubleStrain", "finish"] as Action[])(
    "demo %s restores the previous contents",
    (action) => {
        const state = prepare();
        if (action === "transfer") state.vessels.jigger.ml = 30;
        const m = new Motion(state, vi.fn<(id: number) => void>());
        const original = structuredClone(state.vessels);
        const demo = structuredClone(original);
        const to = action === "measure" ? "jigger" : "glass";
        if (action === "transfer") demo.jigger.ml = 0;
        demo[to].ml = 30;
        state.cue = { id: 7, action, to, demo };
        m.change(state, 10);
        const visible = m.sample(900);
        expect(visible.active).toBe(true);
        expect(visible.finished).toBe(action === "finish");
        expect(visible.vessels.jigger.ml > 0).toBe(action === "measure" || action === "transfer");
        expect(state.vessels).toEqual(original);
        expect(m.sample(4000)).toMatchObject({ vessels: original, finished: false });
    },
);

test.each([
    ["shake", "shaker"],
    ["dryShake", "shaker"],
    ["stir", "mixing"],
    ["blend", "blender"],
    ["muddle", "glass"],
] as [Action, VesselId][])("held %s continues for as long as pressed, then settles", (action, to) => {
    const state = prepare();
    const m = new Motion(state, vi.fn<(id: number) => void>());
    state.cue = { id: 1, action, to, live: true };
    m.change(state, 100);
    const held = m.sample(5800);
    expect(held.agitation).toBe(1);
    expect(held.destination).toBe(to);
    expect([...stations(held), "glass"]).toContain(to);
    expect(activeTool(held)).toBe(action === "muddle" ? "muddler" : "spoon");
    state.cue = undefined;
    m.change(state, 5801);
    expect(m.sample(5910).lifted).toBeGreaterThan(0);
    expect(m.sample(6110).active).toBe(false);
});

test.each([false, true])("the bottle reaches the receiving vessel before the timer dispenses a dose, reduced motion %s", (reduced) => {
    const state = prepare();
    const m = new Motion(state, vi.fn<(id: number) => void>());
    const lead = pourLeadMs(reduced);
    state.cue = { id: 1, action: "measure", to: "jigger", live: true };
    m.change(state, 100);
    expect(m.sample(100, reduced).lifted).toBe(0);
    expect(m.sample(100 + lead / 2, reduced).flowing).toBe(0);
    const first = m.sample(100 + lead, reduced);
    expect(first.lifted).toBe(1);
    expect(first.flowing).toBe(1);
    expect(first.dispensed).toBe(0);
});

test("release stops a continuous stream before the bottle moves away, a subsequent action interrupts the return", () => {
    const state = prepare();
    const m = new Motion(state, vi.fn<(id: number) => void>());
    state.cue = { id: 1, action: "measure", to: "jigger", live: true };
    m.change(state, 100);
    state.vessels.jigger.ml = 30;
    m.change(state, 650);
    expect(m.sample(654).dispensed).toBe(30);
    state.cue = undefined;
    m.change(state, 655);
    expect(m.sample(656).flowing).toBe(0);
    state.cue = { id: 2, action: "transfer", from: "jigger", to: "glass" };
    m.change(state, 659);
    expect(m.sample(1200).source).toBe("jigger");
});

test("moving across the mouth and body keeps the same target until the bottle leaves", () => {
    const anchors = [{ item: "jigger" as const, x: 120, y: 260, mouth: 135, radius: 22 }];
    expect(aim(anchors, "bottle", 120, 160).over).toBe("jigger");
    expect(aim(anchors, "bottle", 120, 80).over).toBe("jigger");
    expect(aim(anchors, "bottle", 310, 80).over).toBeUndefined();
    expect(aim(anchors, "jigger", 120, 140).over).toBeUndefined();
});

test("a short glass also receives drops onto its captured caption", () => {
    const anchors = [{ item: "glass" as const, x: 132, y: 144, mouth: 99, radius: 22, label: { left: 110, right: 155, top: 148, bottom: 173 } }];
    expect(aim(anchors, "ice", 145, 169).over).toBe("glass");
    expect(aim(anchors, "bottle", 150, 172).over).toBe("glass");
    expect(aim(anchors, "bottle", 132, 144).over).toBe("glass");
    expect(aim(anchors, "bottle", 132, 99).over).toBe("glass");
    expect(aim(anchors, "glass", 150, 172).over).toBeUndefined();
    expect(aim(anchors, "ice", 145, 179).over).toBeUndefined();
});

test("compact marker placement does not change the physical drag anchors or keyboard order", () => {
    const state = prepare();
    for (const v of Object.values(state.vessels)) v.ml = 30;
    const frame = new Motion(state, vi.fn<(id: number) => void>()).sample(0);
    for (const width of [294, 334, 364, 404]) {
        const height = 0.69 * (width + 26);
        const anchors = simpleLayout(frame, width, height);
        const raw = structuredClone(anchors);
        const labels = markerLayout(anchors, width, height);
        expect(anchors).toEqual(raw);
        expect(labels.map((l) => l.item)).toEqual(anchors.map((a) => a.item));
        for (const [i, a] of labels.entries()) {
            expect(a.y + 29).toBeLessThanOrEqual(height);
            for (const b of labels.slice(i + 1)) {
                expect(Math.abs(a.x - b.x) >= width * 0.16 - 0.01 || Math.abs(a.y - b.y) >= 26.99).toBe(true);
            }
        }
    }
});

test("single-layer snapshots blend tint and opacity in transit", () => {
    const state = prepare();
    state.vessels.glass = { ml: 30, capacity: 330, color: "#000", opacity: 0.17, layers: [{ ml: 30, color: "#000", opacity: 0.17 }] };
    const m = new Motion(state, vi.fn<(id: number) => void>());
    state.vessels.glass = { ml: 60, capacity: 330, color: "#ffffff", opacity: 0.77, layers: [{ ml: 60, color: "#ffffff", opacity: 0.77 }] };
    state.cue = { id: 1, action: "pour", to: "glass" };
    m.change(state, 0);
    const view = m.sample(725).vessels.glass;
    expect(view.ml).toBeCloseTo(45, 0);
    expect(view.opacity).toBeCloseTo(0.47, 2);
    expect(view.color).toBe("#7e7e7e");
    expect(view.layers).toBeUndefined();
});

test("stirring dissolves the drizzle continuously without creating a new liquid layer", () => {
    const state = prepare();
    const mixture = { ml: 150, capacity: 330, color: "#f05629" };
    state.vessels.glass = { ...mixture, gradient: { top: "#ffaf0b", bottom: "#d60118", fraction: 0.1 } };
    const m = new Motion(state, vi.fn<(id: number) => void>());
    state.vessels.glass = mixture;
    state.cue = { id: 1, action: "stir", to: "glass" };
    m.change(state, 0);
    const first = m.sample(500).vessels.glass;
    const later = m.sample(1100).vessels.glass;
    expect(first.ml).toBe(150);
    expect(first.gradient!.fraction).toBeGreaterThan(later.gradient!.fraction);
    expect(first.gradient!.bottom).not.toBe(later.gradient!.bottom);
    expect(later.gradient!.fraction).toBeGreaterThan(0);
    expect(m.sample(2100).vessels.glass.gradient).toBeUndefined();
});

test("mixing keeps layer and vessel volumes equal throughout a stir", () => {
    const state = prepare();
    state.vessels.glass = {
        ml: 90,
        capacity: 330,
        color: "#aa5500",
        layers: [
            { ml: 60, color: "#ff0000" },
            { ml: 30, color: "#00ff00" },
        ],
    };
    const m = new Motion(state, vi.fn<(id: number) => void>());
    state.vessels.glass = { ml: 101, capacity: 330, color: "#aa5500", layers: [{ ml: 101, color: "#aa5500" }] };
    state.cue = { id: 1, action: "stir", to: "glass" };
    m.change(state, 0);
    for (const time of [400, 680, 930, 1270]) {
        const v = m.sample(time).vessels.glass;
        expect(v.layers).toHaveLength(2);
        expect(v.layers!.reduce((sum, l) => sum + l.ml, 0)).toBeCloseTo(v.ml);
    }
    expect(m.sample(2000).vessels.glass.layers).toHaveLength(1);
});

test("the renderer does not double-count doses already committed by the engine", () => {
    const state = prepare();
    state.bottle = { name: "金酒", color: "#ffffff", usedMl: 50 };
    const m = new Motion(state, vi.fn<(id: number) => void>());
    state.vessels.jigger.ml = 30;
    state.bottle.usedMl = 80;
    state.cue = { id: 1, action: "measure", to: "jigger", from: "bottle" };
    m.change(state, 100);
    expect(m.sample(105).bottle!.usedMl).toBe(50);
    expect(m.sample(850).bottle!.usedMl).toBeCloseTo(65, 0);
    expect(m.sample(1800).bottle!.usedMl).toBe(80);
    const demo = structuredClone(state.vessels);
    demo.jigger.ml += 15;
    state.cue = { id: 2, action: "measure", to: "jigger", demo };
    m.change(state, 1900);
    expect(m.sample(3100).bottle!.usedMl).toBeGreaterThan(80);
    expect(m.sample(5000).bottle!.usedMl).toBe(80);
});

test("a mixing glass containing only fruit remains selectable", () => {
    const state = prepare();
    state.vessels.mixing.solids = [{ name: "青柠", color: "#00ff00" }];
    const m = new Motion(state, vi.fn<(id: number) => void>());
    expect(stations(m.sample(0))).toContain("mixing");
});
