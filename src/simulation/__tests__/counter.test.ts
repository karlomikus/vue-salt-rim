// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mount, type VueWrapper } from "@vue/test-utils";
import { proxyRefs, shallowRef } from "vue";
import { createI18n } from "vue-i18n";
import zh from "@/locales/messages/zh-CN.json";
import BarControls from "../BarControls.vue";
import { counterKey, useCounter } from "../useCounter";
import { addStep } from "../core/plan";
import { dose, type Step, type Formula, type Material } from "../core/recipe";
import { space, viewAll, volume } from "../core/engine";
import type { Workspace } from "../useWorkshop";

const gin = { id: 1, catalog_id: "gin", name: "Gin", units: "ml", color: "#feffff", strength: 40, zh: { vessel: "spirit", name: "金酒" } } as Material;
const stock = new Map([[gin.id, gin]]);
const workspace: Workspace = { materials: [gin], stock, glasses: [], methods: [], tools: [], categories: [] };
const steps: Step[] = [];
addStep(steps, "measure", "jigger", "量取 45 毫升金酒", dose(1, 45, "ml"), "Jigger");
addStep(steps, "transfer", "glass", "转入成品杯", undefined, null, "jigger");
addStep(steps, "finish", "glass", "展示成品");
const target = { name: "Test drink", ingredients: [{ ingredient: gin, amount: 45, units: "ml" }], steps } as Formula;
type Bar = ReturnType<typeof createBar>;
const createBar = () => proxyRefs(useCounter(shallowRef(workspace)));
const language = () => createI18n({ legacy: false, locale: "zh-CN", messages: { "zh-CN": zh } });

describe("counter input, playback and history", () => {
    let wrapper: VueWrapper;
    let bar: Bar;
    beforeEach(() => {
        vi.useFakeTimers();
        wrapper = mount(
            {
                setup() {
                    bar = createBar();
                },
                render() {
                    return null;
                },
            },
            { global: { plugins: [language()] } },
        );
        bar.start(target, "guide");
    });
    afterEach(() => {
        wrapper.unmount();
        vi.useRealTimers();
    });
    function execute() {
        bar.execute(bar.expected!);
        bar.done(bar.cue!.id);
    }

    it("previews the actual rim, blender, ice, full pour and finish without consuming a step", () => {
        const steps: Step[] = [];
        addStep(steps, "rim", "glass", "杯口蘸半圈糖");
        addStep(steps, "pour", "blender", "加入金酒", dose(1, 130, "ml"));
        addStep(steps, "ice", "blender", "加入六块冰");
        Object.assign(steps[2]!, { ice_ml: 162, ice_kind: "cube" });
        addStep(steps, "blend", "blender", "搅打");
        addStep(steps, "transfer", "glass", "连冰倒入杯中", undefined, null, "blender");
        addStep(steps, "finish", "glass", "展示成品");
        bar.start({ ...target, techniques: ["blend"], steps }, "guide");
        const previews = [];
        for (const index of steps.keys()) {
            const original = viewAll(bar.state, stock);
            bar.demo();
            const demo = bar.cue!.demo!;
            previews.push(demo.glass);
            bar.done(bar.cue!.id);
            expect(bar.jobs).toHaveLength(index);
            expect(viewAll(bar.state, stock)).toEqual(original);
            execute();
            expect(viewAll(bar.state, stock)).toEqual(demo);
        }
        expect(previews[0]).toMatchObject({ rim: "sugar", rimFraction: 0.5 });
        expect(previews[4]).toMatchObject({ ml: 162.5, slushMl: 129.5 });
        expect(bar.state.finished).toBe(true);
    });

    it("applies the current bar method to free mixing and keeps it when saving", () => {
        const method = { id: 1, name: "Stir", description: null, dilution_percentage: 12, zh: { name: "搅拌", model: "stir", description: "在冰上搅拌" } };
        workspace.methods.push(method);
        try {
            bar.start(null, "free");
            bar.execute({ action: "pour", to: "glass", part: dose(1, 50, "ml") });
            bar.done(bar.cue!.id);
            bar.manual("ice", "glass");
            bar.done(bar.cue!.id);
            bar.manual("stir", "glass");
            bar.done(bar.cue!.id);
            const mix = bar.exportMix();
            expect(mix.method?.id).toBe(method.id);
            expect(mix.water).toBeCloseTo(6);
            expect(volume(bar.state.cups.glass)).toBeCloseTo(56);
        } finally {
            workspace.methods.pop();
        }
    });

    it("allows the bottle to reach the rim before fluid moves, with no history on an early release", () => {
        bar.hold(bar.expected!);
        vi.advanceTimersToNextFrame();
        expect(volume(bar.cup)).toBe(0);
        bar.stop();
        expect(bar.hasWork).toBe(false);
        expect(bar.busy).toBe(false);
        expect(bar.frame.index).toBe(0);
    });
    it("resumes a partial pour, rejects duplicate actions and ignores previous animation callbacks", () => {
        bar.hold(bar.expected!);
        vi.advanceTimersByTime(700);
        const partial = volume(bar.cup);
        expect(partial).toBeGreaterThan(0);
        expect(partial).toBeLessThan(45);
        bar.stop();
        expect(bar.expected!.part!.ml + partial).toBeCloseTo(45);
        bar.execute(bar.expected!);
        const cue = bar.cue!.id;
        bar.execute(bar.expected!);
        expect(volume(bar.state.cups.jigger)).toBeCloseTo(45);
        expect(volume(bar.state.cups.glass)).toBe(0);
        bar.done(cue);
        bar.drop("jigger", "glass");
        bar.done(cue);
        expect(bar.busy).toBe(true);
        bar.done(bar.cue!.id);
        execute();
        expect(bar.state.finished).toBe(true);
        const mix = bar.exportMix();
        expect(mix.parts[0]!.amount).toBeCloseTo(45);
        expect(mix.steps?.map((row) => row.action)).toEqual(["measure", "transfer", "finish"]);
    });
    it("stops automatically at the requested quantity without leaking into a later event", () => {
        bar.hold(bar.expected!);
        vi.advanceTimersByTime(5000);
        expect([bar.live, bar.busy, bar.frame.index]).toEqual([false, false, 1]);
        expect(volume(bar.state.cups.jigger)).toBeCloseTo(45);
        bar.stop();
        bar.undo();
        expect(volume(bar.state.cups.jigger)).toBe(0);
        bar.redo();
        expect(bar.frame.index).toBe(1);
        expect(volume(bar.state.cups.jigger)).toBeCloseTo(45);
        bar.undo();
        bar.start(null, "free");
        expect(bar.canRedo).toBe(false);
    });
    it("retries an entire step across multiple stop and resume actions", () => {
        for (let i = 0; i < 2; i++) {
            bar.hold(bar.expected!);
            vi.advanceTimersByTime(480);
            bar.stop();
        }
        expect(bar.frame.partial).toBeGreaterThan(0);
        bar.retry();
        expect(bar.frame.partial).toBe(0);
        expect(bar.expected!.part!.amount).toBe(45);
        expect(bar.jobs).toHaveLength(0);
    });
    it("rebuilds a course step, with all preceding amounts undoable and replayable", () => {
        bar.practiceFrom(2);
        expect(bar.cue).toBeUndefined();
        expect(bar.step?.step).toBe(2);
        expect(bar.inputParts[0]!.amount).toBe(45);
        expect(volume(bar.state.cups.jigger)).toBe(45);
        expect(bar.jobs).toHaveLength(1);
        bar.undo();
        expect(volume(bar.state.cups.jigger)).toBe(0);
        bar.redo();
        execute();
        execute();
        expect(bar.state.finished).toBe(true);
        expect(bar.exportMix().parts[0]?.amount).toBe(45);
    });
    it("ignores invalid step links and never preloads an independent attempt", () => {
        for (const step of [1.5, 0, 99, NaN]) bar.practiceFrom(step);
        expect(bar.jobs).toHaveLength(0);
        bar.start(target, "challenge");
        bar.practiceFrom(2);
        expect(bar.inputParts).toHaveLength(0);
    });
    it("keeps the current step visible until a discrete animation completes", () => {
        bar.demo();
        expect(bar.animating).toBe(false);
        expect(bar.step!.step).toBe(1);
        bar.done(bar.cue!.id);
        bar.execute(bar.expected!);
        expect(bar.animating).toBe(true);
        expect(bar.frame.index).toBe(1);
        expect(bar.step!.step).toBe(1);
        expect(bar.expected!.action).toBe("measure");
        bar.done(bar.cue!.id);
        expect(bar.animating).toBe(false);
        expect(bar.step!.step).toBe(2);
        expect(bar.expected!.action).toBe("transfer");
        bar.undo();
        expect(bar.step!.step).toBe(1);
    });
    it.each([
        ["guide", " ", "jigger"],
        ["free", "Enter", "glass"],
    ] as const)("pours with the keyboard in %s mode without restarting on key repeat", async (mode, key, to) => {
        if (mode === "free") bar.start(null, "free");
        const controls = mount(BarControls, { global: { plugins: [language()], provide: { [counterKey]: bar } } });
        try {
            const button = controls.get("button.hold");
            expect(controls.text()).toContain("15 ml/s");
            await button.trigger("keydown", { key });
            expect(button.attributes("aria-pressed")).toBe("true");
            vi.advanceTimersByTime(640);
            const first = volume(bar.state.cups[to]);
            await button.trigger("keydown", { key, repeat: true });
            vi.advanceTimersByTime(800);
            await button.trigger("keyup", { key });
            vi.advanceTimersByTime(1000);
            expect(button.attributes("aria-pressed")).toBe("false");
            expect(volume(bar.state.cups[to]) - first).toBeCloseTo(12);
            expect(bar.jobs).toHaveLength(1);
        } finally {
            controls.unmount();
        }
    });
    it.each(["hold", "drag"])("keeps a %s pour at 15 ml/s and stops on release", (gesture) => {
        if (gesture === "hold") bar.hold(bar.expected!);
        else bar.pour("jigger");
        vi.advanceTimersByTime(640);
        const started = volume(bar.cup);
        expect(started).toBeGreaterThan(0);
        vi.advanceTimersByTime(800);
        const middle = volume(bar.cup);
        expect(middle - started).toBeCloseTo(12);
        vi.advanceTimersByTime(800);
        const final = volume(bar.cup);
        expect(final - middle).toBeCloseTo(12);
        if (gesture === "hold") bar.stop();
        else bar.pour(null);
        vi.advanceTimersByTime(1600);
        expect(volume(bar.cup)).toBe(final);
        expect(bar.jobs).toHaveLength(1);
        expect(bar.expected?.part?.ml).toBeCloseTo(45 - final);
    });
    it("does not restart over the same target and stops before pouring into a different one", () => {
        bar.start(null, "free");
        bar.pour("glass");
        vi.advanceTimersByTime(640);
        const initial = volume(bar.cup);
        bar.pour("glass");
        vi.advanceTimersByTime(800);
        const glass = volume(bar.cup);
        expect(glass - initial).toBeCloseTo(12);
        bar.pour(null);
        bar.pour("shaker");
        vi.advanceTimersToNextFrame();
        expect(volume(bar.state.cups.shaker)).toBe(0);
        vi.advanceTimersByTime(800);
        bar.pour(null);
        expect(volume(bar.state.cups.glass)).toBe(glass);
        expect(volume(bar.state.cups.shaker)).toBeGreaterThan(0);
        expect(bar.jobs.map((j) => j.to)).toEqual(["glass", "shaker"]);
    });
    it("sets up the same transfer destination after drag measurement and click measurement", () => {
        bar.start(null, "free");
        bar.target = "shaker";
        bar.source = "mixing";
        bar.pour("jigger");
        vi.advanceTimersByTime(890);
        bar.pour(null);
        const measured = volume(bar.state.cups.jigger);
        expect(measured).toBeGreaterThan(0);
        expect([bar.source, bar.target]).toEqual(["jigger", "shaker"]);
        bar.manual("transfer");
        expect(volume(bar.state.cups.shaker)).toBeCloseTo(measured);
    });
    it("keeps a full jigger capped through repeated holds", () => {
        bar.start(null, "free");
        bar.pour("jigger");
        vi.advanceTimersByTime(5000);
        expect(volume(bar.state.cups.jigger)).toBe(60);
        expect(bar.live).toBe(false);
        bar.pour("jigger");
        expect(bar.warning).toBe(true);
        expect(bar.live).toBe(false);
        bar.stop();
        expect(bar.cue).toBeUndefined();
        expect(bar.jobs).toHaveLength(1);
    });
    it("stops a free pour at the space left by liquid and ice, and undo restores both", () => {
        bar.start(null, "free");
        bar.execute({ action: "pour", to: "glass", part: dose(gin.id, 210, "ml") });
        bar.done(bar.cue!.id);
        bar.manual("ice", "glass");
        bar.done(bar.cue!.id);
        const before = structuredClone(bar.state.cups.glass);
        bar.pour("glass");
        vi.advanceTimersByTime(2000);
        expect(bar.live).toBe(false);
        expect(space(bar.cup)).toBe(0);
        expect(bar.jobs.at(-1)?.part?.ml).toBeCloseTo(space(before));
        bar.pour(null);
        bar.undo();
        expect(bar.state.cups.glass).toEqual(before);
    });
    it("stops on blur and cancels a pending frame on reset", () => {
        bar.start(null, "free");
        bar.pour("glass");
        vi.advanceTimersByTime(700);
        window.dispatchEvent(new Event("blur"));
        const initial = volume(bar.state.cups.glass);
        vi.advanceTimersByTime(1200);
        expect(initial).toBeGreaterThan(0);
        expect(volume(bar.state.cups.glass)).toBe(initial);
        expect(bar.live).toBe(false);
        bar.pour("glass");
        vi.advanceTimersByTime(700);
        bar.start(target, "guide");
        vi.advanceTimersByTime(1400);
        expect(bar.inputParts).toHaveLength(0);
        expect(volume(bar.state.cups.glass)).toBe(0);
        expect(bar.selected?.id).toBe(gin.id);
    });
    it("cannot change a guided recipe by dragging to the wrong vessel or by previewing it", () => {
        bar.pour("mixing");
        expect(bar.warning).toBe(true);
        bar.pour(null);
        bar.demo();
        expect(bar.cue?.demo?.jigger.ml).toBe(45);
        expect(volume(bar.state.cups.jigger)).toBe(0);
        bar.done(bar.cue!.id);
        expect(bar.hasWork).toBe(false);
        expect(bar.frame.index).toBe(0);
        expect(bar.cue).toBeUndefined();
    });
    it("correctly reports the vessel and amount after a studio → lab → studio handoff", () => {
        bar.start(null, "free");
        bar.manual("pour", "glass");
        bar.done(bar.cue!.id);
        bar.manual("ice", "glass");
        bar.done(bar.cue!.id);
        const draft = bar.exportMix();
        bar.start(null, "free", draft);
        expect(bar.inputParts).toEqual(draft.parts);
        expect(bar.state.cups.glass).toEqual(draft.vessel);
        expect(bar.hasWork).toBe(false);
        expect(bar.exportMix().steps).toEqual(draft.steps);
    });
});
