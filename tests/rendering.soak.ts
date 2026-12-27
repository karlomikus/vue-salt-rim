// Node 24 + Chromium. One visible document, actual Vue and WebGL renderers.
// Use --quick for a smoke check only. The sustained path runs at least 31 min.
import assert from "node:assert/strict";
import { chromium, type Page } from "@playwright/test";
import { createSceneServer } from "./rendering.server.ts";
import type { Cue, GlassId, VesselId } from "../src/simulation/rendering/types";

const quick = process.argv.includes("--quick");
const duration = quick ? 0 : 31 * 60_000;
const report = (value: object) => console.log(JSON.stringify(value));

// Feed snapshots through the same public props as StudioView. These are
// rendering inputs, not a replacement for recipe, stock or ABV calculations.
async function drinks(page: Page) {
    return page.evaluate(async () => {
        const test = window.benchTest;
        const state = test.state;
        const start = performance.now();
        const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
        let actions = 0;
        const act = (cue: Omit<Cue, "id">) => {
            state.target = cue.to;
            actions++;
            return test.act(cue);
        };
        const wait = async (id: number) => {
            const since = performance.now();
            while (!test.events.includes("done:" + id)) {
                if (performance.now() - since > 12_000) throw new Error("Animation stalled at " + state.cue?.action);
                await delay(38);
            }
        };
        const hold = async (action: Cue["action"], to: VesselId) => {
            act({ action, to, live: true });
            await delay(1020);
            state.cue = undefined;
            await delay(340);
        };
        const reset = (glass: GlassId, capacity: number) => {
            state.finished = false;
            state.glass = glass;
            state.vessels.glass = { ml: 0, color: "#d7ad54", capacity };
            for (const id of ["shaker", "jigger", "mixing", "blender"] as const) {
                state.vessels[id] = { ml: 0, color: "#e6be69", capacity: state.vessels[id].capacity };
            }
        };
        const finish = async () => {
            state.finished = true;
            await wait(act({ action: "finish", to: "glass" }));
        };
        const v = state.vessels;
        test.frames.length = test.events.length = 0;
        reset("rocks", 250);
        state.bottle = { name: "威士忌", color: "#b07327", abv: 42, kind: "spirit" };
        state.ice = "cube";
        state.garnish = "twist";
        state.tool = "boston";
        act({ action: "measure", to: "jigger", from: "bottle", live: true });
        await delay(260);
        for (let i = 1; i <= 10; i++) {
            v.jigger.ml = 4.5 * i;
            await delay(80);
        }
        state.cue = undefined;
        await delay(325);
        v.jigger.ml = 0;
        v.shaker.ml = 45;
        await wait(act({ action: "transfer", from: "jigger", to: "shaker" }));
        v.shaker = { ...v.shaker, ml: 110, foam: 0.63 };
        await hold("dryShake", "shaker");
        v.shaker.ice = "cube";
        v.shaker.iceMl = 75;
        await wait(act({ action: "ice", to: "shaker" }));
        await hold("shake", "shaker");
        v.shaker.ml = 0;
        v.glass = { ...v.glass, ml: 123, ice: "sphere", iceMl: 60, foam: 0.38, chilled: true };
        await wait(act({ action: "doubleStrain", from: "shaker", to: "glass" }));
        v.glass.garnish = ["twist", "cherry"];
        await wait(act({ action: "garnish", to: "glass" }));
        await finish();

        reset("highball", 330);
        state.garnish = "mint";
        state.ice = "crushed";
        state.bottle = { name: "糖浆", color: "#ac3127", kind: "syrup" };
        state.tool = "muddler";
        v.glass = { ...v.glass, ml: 80, solids: [{ name: "薄荷", color: "#568532" }], crushed: true };
        await hold("muddle", "glass");
        state.tool = "spoon";
        v.glass.ice = "crushed";
        v.glass.iceMl = 68;
        await hold("stir", "glass");
        v.glass.layers = [
            { ml: 80, color: "#e0b44e" },
            { ml: 30, color: "#ac3127" },
        ];
        v.glass.ml = 110;
        await wait(act({ action: "layer", to: "glass", from: "bottle" }));
        state.bottle = { name: "苏打水", color: "#e0efee", kind: "soda" };
        v.glass.ml = 210;
        v.glass.layers = undefined;
        v.glass.bubbles = 0.72;
        await wait(act({ action: "top", to: "glass", from: "bottle" }));
        v.glass.garnish = ["mint", "lime"];
        await wait(act({ action: "garnish", to: "glass" }));
        await finish();

        reset("margarita", 300);
        state.garnish = "lime";
        state.bottle = { name: "青柠汁", color: "#bde067", kind: "juice" };
        state.tool = "blender";
        v.glass.rim = "salt";
        v.glass.rimFraction = 0.5;
        await wait(act({ action: "rim", to: "glass" }));
        v.blender = { ...v.blender, ml: 145, ice: "crushed", iceMl: 57 };
        await hold("blend", "blender");
        v.blender.ml = 0;
        v.blender.iceMl = 0;
        v.glass = { ...v.glass, ml: 157, ice: "crushed", iceMl: 45, foam: 0.24 };
        await wait(act({ action: "transfer", from: "blender", to: "glass" }));
        v.glass.garnish = ["lime"];
        await wait(act({ action: "garnish", to: "glass" }));
        await finish();
        const image = await test.snapshot();
        if (!image || image.type !== "image/jpeg") throw new Error("Missing JPEG after finish");
        const canvas = document.querySelector("canvas")!;
        const error = canvas.getContext("webgl2")!.getError();
        const { frames } = test;
        const intervals = frames
            .slice(1)
            .map((n, i) => n - frames[i]!)
            .sort((a, b) => a - b);
        const elapsed = Math.round(performance.now() - start);
        const result = {
            actions,
            elapsed,
            frames: frames.length,
            fps: +((1000 * frames.length) / elapsed).toFixed(2),
            p95: Math.round(intervals[Math.floor(intervals.length * 0.95)]!),
            max: Math.round(intervals.at(-1)!),
            jpeg: image.size,
            gl: test.resources(),
            error,
            visible: document.visibilityState === "visible",
        };
        // Test counters must not retain frame histories between drinks.
        test.frames.length = test.events.length = 0;
        return result;
    });
}

const { server, url } = await createSceneServer(5263);
try {
    const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL, headless: true });
    try {
        const page = await browser.newPage({
            viewport: { width: 360, height: 320 },
            deviceScaleFactor: 1,
            isMobile: true,
            hasTouch: true,
            reducedMotion: "no-preference",
        });
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(e.message));
        page.on("console", (m) => {
            if (m.type() === "error" || /GL_INVALID|WebGL.*error/i.test(m.text())) errors.push(m.text().slice(0, 180));
        });
        const cdp = await page.context().newCDPSession(page);
        await cdp.send("Performance.enable");
        await page.goto(new URL(quick ? "__render?traceGL" : "__render", url).href);
        await page.bringToFront();
        await page.locator("[data-item=glass]").waitFor();
        await page.locator("[data-item=glass]").tap();
        const setup = await page.evaluate(() => {
            document.addEventListener("visibilitychange", () => {
                if (document.hidden) document.body.dataset.hidden = "yes";
            });
            const canvas = document.querySelector("canvas")!;
            const gl = canvas.getContext("webgl2")!;
            const device = gl.getExtension("WEBGL_debug_renderer_info");
            return {
                visibility: document.visibilityState,
                canvas: [canvas.width, canvas.height],
                renderer: device ? gl.getParameter(device.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
            };
        });
        assert.equal(setup.visibility, "visible");
        report({ stage: "warmup", at: new Date(), chrome: browser.version(), ...setup });
        const metrics = async () => {
            const before = await cdp.send("Performance.getMetrics");
            await cdp.send("HeapProfiler.collectGarbage");
            const after = await cdp.send("Performance.getMetrics");
            const metric = (name: string) => Math.round(after.metrics.find((m) => m.name === name)!.value);
            return {
                beforeGC: Math.round(before.metrics.find((m) => m.name === "JSHeapUsedSize")!.value),
                heap: metric("JSHeapUsedSize"),
                nodes: metric("Nodes"),
                docs: metric("Documents"),
                listeners: metric("JSEventListeners"),
            };
        };
        const warmup = await drinks(page);
        const baseline = await metrics();
        const start = performance.now();
        report({ stage: "start", at: new Date(), warmup, baseline });
        let deadline = start + 180_000,
            count = 0,
            frames = 0,
            actions = 0,
            elapsed = 0;
        const changes: number[] = [];
        do {
            const sample = await drinks(page);
            count++;
            frames += sample.frames;
            actions += sample.actions;
            elapsed += sample.elapsed;
            assert(sample.visible && sample.frames > 20 && sample.error === 0);
            if (Object.entries(sample.gl).some(([key, value]) => value !== warmup.gl[key as keyof typeof warmup.gl])) changes.push(count);
            const memory = performance.now() >= deadline || elapsed >= duration ? await metrics() : undefined;
            if (memory) deadline += 180_000;
            report({ round: count, ...sample, totalMs: elapsed, memory });
        } while (elapsed < duration);
        assert.equal(await page.evaluate(() => document.body.dataset.hidden), undefined, "Page went into the background");
        const contents = await page.evaluate(() => JSON.stringify(window.benchTest.state.vessels));
        await page.evaluate(() => document.querySelector("canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
        await page.locator('[data-mode="simple"] svg').waitFor();
        const fallback = await page.evaluate(async () => (await window.benchTest.snapshot())?.type);
        assert.equal(fallback, "image/jpeg");
        await page.evaluate(() => (window.benchTest.state.mode = "3d"));
        await page.locator('[data-mode="3d"] [data-item="glass"]').waitFor();
        assert.equal(await page.evaluate(() => JSON.stringify(window.benchTest.state.vessels)), contents);
        assert.equal(await page.evaluate(async () => (await window.benchTest.snapshot())?.type), "image/jpeg");
        await page.evaluate(() => (window.benchTest.display.mounted = false));
        await page.locator(".bar-scene").waitFor({ state: "detached" });
        const retirement = await page.evaluate(() => window.benchTest.retirement());
        report({
            stage: "end",
            at: new Date(),
            actions,
            frames,
            count,
            elapsed,
            hz: +((frames * 1000) / elapsed).toFixed(2),
            changes,
            fallback,
            recovered: true,
            retirement,
            errors,
        });
        assert.deepEqual(errors, []);
        assert.deepEqual(changes, []);
        assert.equal(retirement.contexts, 2, "Expected only the original and the restored renderer");
        assert.equal(retirement.lost, retirement.contexts, "GL resources remained on a live context");
        assert.deepEqual(retirement.valid, { buffers: 0, textures: 0, programs: 0 });
    } finally {
        await browser.close();
    }
} finally {
    await server.close();
}
