// Run from frontend with Node 24. This harness serves only the two actual Vue
// components and requires no account. Full-stack user journeys run separately.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser, type Page } from "@playwright/test";
import { createSceneServer } from "./rendering.server.ts";
import type { Action, GlassId, ToolId, VesselId } from "../src/simulation/rendering/types";

const root = path.resolve(import.meta.dirname, "..");
const gear = JSON.parse(await readFile(path.join(root, "./resources/data/knowledge/gear.json"), "utf8"));
const ids = [...Object.values(gear.glasses), ...Object.values(gear.utensils)].map((g) => (g as { model: GlassId | ToolId }).model);
const { server, url } = await createSceneServer(5198);
const errors: string[] = [];

async function open(page: Page) {
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
        if (m.type() === "error" || /GL_INVALID|WebGL.*error/i.test(m.text())) errors.push(m.text());
    });
    await page.goto(new URL("__render", url).href);
    await page.locator('[data-item="glass"]').waitFor();
}

async function anchor(page: Page, item: string) {
    const b = (await page.locator('[data-item="' + item + '"]').boundingBox())!;
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

async function nextFrame(page: Page) {
    await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

async function drag(page: Page, from: string, to: string) {
    const a = await anchor(page, from);
    const b = await anchor(page, to);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y - 90, { steps: 6 });
}

async function pointerTest(page: Page) {
    await page.locator('[data-item="glass"]').press("Enter");
    await drag(page, "ice", "glass");
    await page.mouse.up();
    await drag(page, "bottle", "jigger");
    await page.waitForFunction(() => window.benchTest.events.includes("pour:jigger"));
    await page.mouse.up();
    const log = await page.evaluate(() => window.benchTest.events);
    assert(log.includes("pick:glass"));
    assert(log.includes("drop:ice:glass"), "Missing ice drop in " + log.join(", "));
    assert.deepEqual(
        log.filter((event) => event.startsWith("pour:")),
        ["pour:jigger", "pour:null"],
    );
}

async function cancelledPour(page: Page) {
    await page.evaluate(() => (window.benchTest.events.length = 0));
    await drag(page, "bottle", "jigger");
    await page.mouse.move(10, 15);
    await page.waitForTimeout(200);
    assert.deepEqual(await page.evaluate(() => window.benchTest.events), [], "crossing a vessel accidentally started a pour");
    await page.mouse.up();
    assert.deepEqual(await page.evaluate(() => window.benchTest.events), [], "release without a target sent a stop event");
    const glass = await anchor(page, "glass");
    await drag(page, "bottle", "jigger");
    await page.waitForFunction(() => window.benchTest.events.includes("pour:jigger"));
    await page.mouse.move(glass.x, glass.y);
    await page.waitForFunction(() => window.benchTest.events.includes("pour:glass"));
    assert.deepEqual(await page.evaluate(() => window.benchTest.events), ["pour:jigger", "pour:null", "pour:glass"]);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    assert.deepEqual(await page.evaluate(() => window.benchTest.events), ["pour:jigger", "pour:null", "pour:glass", "pour:null"]);
    assert.equal(await page.evaluate(() => window.benchTest.state.cue), undefined);
    await page.waitForTimeout(310);
    await page.evaluate(() => (window.benchTest.events.length = 0));
}

async function startupFailures(browser: Browser) {
    const noGL = await browser.newPage();
    await noGL.addInitScript(() => {
        // Reproduce a delayed first layout at startup. Neither the old
        // zero-sized SVG nor stacked buttons may accept pointer events.
        const observed = new MutationObserver(() => {
            const marker = document.querySelector<HTMLElement>('[data-item="ice"]');
            if (!marker) return;
            observed.disconnect();
            document.documentElement.dataset.initialIce = marker.style.left;
        });
        observed.observe(document, { childList: true, subtree: true });
        window.ResizeObserver = class extends ResizeObserver {
            override observe(target: Element, options?: ResizeObserverOptions) {
                requestAnimationFrame(() => super.observe(target, options));
            }
        };
        HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
            apply(get, canvas, args) {
                if (args[0] === "webgl2") return null;
                return Reflect.apply(get, canvas, args);
            },
        });
    });
    await open(noGL);
    await noGL.locator('[data-mode="simple"] svg').waitFor();
    assert.equal(await noGL.locator("canvas").count(), 0);
    assert((await noGL.evaluate(() => parseFloat(document.documentElement.dataset.initialIce!))) > 0);
    await pointerTest(noGL);
    await noGL.evaluate(() => {
        const { state } = window.benchTest;
        state.finished = true;
        state.vessels.glass = { capacity: 330, ml: 117, ice: "cube", iceMl: 33, color: "#de932b" };
    });
    await noGL.waitForFunction(() => document.querySelectorAll(".bench-plan rect[rx]").length === 1);
    assert.equal(await noGL.evaluate(async () => (await window.benchTest.snapshot())?.type), "image/jpeg");
    assert.equal(await noGL.locator("canvas").count(), 0, "Simple photo created a persistent canvas");
    assert(
        await noGL.evaluate(async () => {
            HTMLCanvasElement.prototype.toBlob = (callback) => callback(null);
            return (await window.benchTest.snapshot()) === null;
        }),
        "An encoder failure should leave the recipe usable without a photo",
    );
    assert.equal(await noGL.evaluate(() => window.benchTest.state.vessels.glass.ml), 117);
    await noGL.close();

    const offline = await browser.newPage();
    offline.on("pageerror", (err) => errors.push(err.message));
    // Simulate a missing dynamically imported 3D module. The browser's
    // failed-resource console entry is expected only on this dedicated page.
    await offline.route("**/src/simulation/rendering/stage.ts*", (route) => route.abort("failed"));
    await offline.goto(new URL("__render", url).href);
    await offline.locator('[data-mode="simple"] svg').waitFor({ timeout: 9500 });
    await pointerTest(offline);
    await offline.close();

    const interrupted = await browser.newPage();
    interrupted.on("pageerror", (err) => errors.push(err.message));
    await interrupted.route("**/textures/walnut.webp*", (route) => route.request().resourceType() === "image" ? route.abort() : route.continue());
    await interrupted.goto(new URL("__render", url).href);
    await interrupted.locator('[data-mode="simple"] svg').waitFor({ timeout: 9500 });
    await interrupted.unroute("**/textures/walnut.webp*");
    await interrupted.evaluate(() => (window.benchTest.state.mode = "3d"));
    await interrupted.locator('[data-mode="3d"] .bar-scene__marker').first().waitFor();
    assert.equal(await interrupted.locator("canvas").count(), 1);
    await interrupted.close();

    const late = await browser.newPage();
    late.on("pageerror", (err) => errors.push(err.message));
    let resume!: () => void;
    const release = new Promise<void>((resolve) => (resume = resolve));
    await late.route("**/src/simulation/rendering/stage.ts*", async (route) => {
        await release;
        await route.continue();
    });
    const requested = late.waitForRequest("**/src/simulation/rendering/stage.ts*", { timeout: 9500 });
    await late.goto(new URL("__render", url).href, { waitUntil: "domcontentloaded" });
    await requested;
    await late.evaluate(() => (window.benchTest.display.mounted = false));
    await late.locator(".bar-scene").waitFor({ state: "detached" });
    resume();
    await late.evaluate(() => (window.benchTest.display.mounted = true));
    await late.locator('[data-mode="3d"] canvas').waitFor();
    assert.equal(await late.locator("canvas").count(), 1);
    await late.close();
}

async function orbitAndPick(page: Page) {
    const b = await anchor(page, "bottle");
    await page.mouse.click(b.x, b.y - 128);
    assert.equal(await page.evaluate(() => window.benchTest.events.at(-1)), "pick:bottle");
    const before = await anchor(page, "glass");
    await page.mouse.move(360, 53);
    await page.mouse.down();
    await page.mouse.move(518, 109, { steps: 5 });
    await page.mouse.up();
    await nextFrame(page);
    assert.notEqual((await anchor(page, "glass")).x, before.x);
    await page.locator(".bar-scene").press("Home");
    await nextFrame(page);
}

async function lessonTest(page: Page, three: boolean) {
    await page.evaluate(() => {
        window.benchTest.events.length = 0;
        window.benchTest.state.readonly = true;
    });
    const stage = page.locator('[data-readonly="true"]');
    await stage.waitFor();
    assert.equal(await stage.locator("button").count(), 0);
    assert.match((await stage.getAttribute("aria-label"))!, /示范/);
    await page.evaluate(() => window.benchTest.language("en-US"));
    assert.match((await stage.getAttribute("aria-label"))!, three ? /Demonstration.*Drag/ : /Demonstration.*Watch/);
    await page.evaluate(() => window.benchTest.language("zh-CN"));
    await page.locator('[data-item="glass"]').click();
    await drag(page, "ice", "glass");
    await page.mouse.up();
    await drag(page, "bottle", "jigger");
    await page.waitForTimeout(220);
    await page.mouse.up();
    assert.deepEqual(await page.evaluate(() => window.benchTest.events), []);
    if (three) {
        const initial = await anchor(page, "glass");
        await page.mouse.move(358, 42);
        await page.mouse.down();
        await page.mouse.move(500, 95, { steps: 7 });
        await page.mouse.up();
        await nextFrame(page);
        assert.notEqual((await anchor(page, "glass")).x, initial.x, "camera locked during lesson");
        await stage.press("Home");
    }
    const id = await page.evaluate(() => {
        const test = window.benchTest;
        test.state.tool = "press";
        test.state.bottle = { name: "青柠汁", kind: "juice", color: "#b3ce4e", usedMl: 12 };
        const demo = { ...test.state.vessels, jigger: { ...test.state.vessels.jigger, ml: 15, color: test.state.bottle.color } };
        return test.act({ action: "measure", to: "jigger", from: "bottle", demo });
    });
    await page.waitForTimeout(570);
    const open = await stage.screenshot();
    await page.waitForTimeout(410);
    assert(!open.equals(await stage.screenshot()), "press did not animate");
    await page.waitForFunction((i) => window.benchTest.events.includes("done:" + i), id);
    assert.deepEqual(await page.evaluate(() => window.benchTest.events), ["done:" + id]);
    await page.evaluate(() => {
        window.benchTest.state.readonly = false;
        window.benchTest.state.tool = "spoon";
    });
    await page.locator('button[data-item="glass"]').waitFor();
}

async function soundTest(page: Page) {
    await page.evaluate(() => {
        window.benchTest.state.volume = 0.46;
        window.benchTest.act({ action: "shake", to: "shaker", live: true });
    });
    const sounding = () => page.waitForFunction(() => window.benchTest.peak() > 0.0001, undefined, { timeout: 3500 });
    await sounding();
    await page.evaluate(() => (window.benchTest.state.volume = 0));
    await page.waitForTimeout(240);
    assert(await page.evaluate(() => window.benchTest.peak() < 0.00001), "mute did not stop sound");
    await page.evaluate(() => (window.benchTest.state.volume = 0.22));
    await sounding();
    await page.evaluate(() => (window.benchTest.state.cue = undefined));
    await page.waitForTimeout(420);
    assert(await page.evaluate(() => window.benchTest.peak() < 0.00001), "sound still playing after release");
    const raisedAt = await page.evaluate(() => {
        window.benchTest.act({ action: "measure", to: "jigger", live: true });
        return performance.now();
    });
    await sounding();
    assert((await page.evaluate((start) => performance.now() - start, raisedAt)) >= 200, "pour was audible while the bottle was upright");
    await page.evaluate(() => (window.benchTest.state.cue = undefined));
    await page.waitForTimeout(360);
    assert(await page.evaluate(() => window.benchTest.peak() < 0.00001), "pour was audible after release");
}

async function heldActions(page: Page) {
    const commands: [Action, VesselId][] = [
        ["shake", "shaker"],
        ["dryShake", "shaker"],
        ["blend", "blender"],
        ["muddle", "glass"],
        ["stir", "mixing"],
    ];
    await page.evaluate(() => {
        for (const cup of Object.values(window.benchTest.state.vessels)) cup.ml = cup.capacity / 3;
    });
    for (const [action, to] of commands) {
        await page.evaluate(({ action, to }) => window.benchTest.act({ action, to, live: true }), { action, to });
        await page.waitForTimeout(340);
        const first = await page.locator("canvas").screenshot();
        await page.waitForTimeout(93);
        const second = await page.locator("canvas").screenshot();
        assert(!first.equals(second), "motion stopped during " + action);
        await page.evaluate(() => (window.benchTest.state.cue = undefined));
        await page.waitForTimeout(340);
        const after = await page.locator("canvas").screenshot();
        assert(!second.equals(after), "tool failed to return after " + action);
    }
    const id = await page.evaluate(() => {
        window.benchTest.state.vessels.glass.ml = 0;
        window.benchTest.state.vessels.jigger.ml = 0;
        const { vessels } = window.benchTest.state;
        return window.benchTest.act({ action: "measure", to: "jigger", demo: { ...vessels, jigger: { ...vessels.jigger, ml: 30 } } });
    });
    await page.waitForFunction(() => document.querySelector('[data-item="jigger"] b')?.textContent?.includes("ml"));
    await page.waitForFunction((i) => window.benchTest.events.includes("done:" + i), id);
    assert.equal(await page.evaluate(() => window.benchTest.state.vessels.jigger.ml), 0);
}

async function resourceTest(page: Page) {
    const exercise = () =>
        page.evaluate(async () => {
            const test = window.benchTest;
            const state = test.state;
            for (let i = 0; i < 8; i++) {
                state.glass = i % 2 ? "margarita" : "rocks";
                state.tool = i % 2 ? "hawthorne" : "spoon";
                state.ice = i % 2 ? "cube" : "crushed";
                state.bottle = { name: "原料 " + i, kind: i % 2 ? "spirit" : "syrup", color: i % 2 ? "#ddeeff" : "#ec8d32" };
                state.vessels.glass =
                    i % 2
                        ? { capacity: 300, ml: 115, color: "#dac260", foam: 0.47, chilled: true, rim: "salt", rimFraction: 0.5, garnish: ["mint", "orange"] }
                        : {
                              capacity: 250,
                              ml: 108,
                              color: "#ef951c",
                              ice: "sphere",
                              iceMl: 62,
                              garnish: ["twist"],
                              layers: [
                                  { ml: 83, color: "#a92517" },
                                  { ml: 25, color: "#edbc24" },
                              ],
                          };
                const count = test.frames.length,
                    deadline = performance.now() + 4000;
                while (test.frames.length === count) {
                    if (performance.now() > deadline) throw new Error("No WebGL frame after model change");
                    await new Promise<void>((r) => requestAnimationFrame(() => r()));
                }
            }
            return test.resources();
        });
    const before = await exercise();
    assert.deepEqual(await exercise(), before, "replacing glass, ice or garnish leaked GL handles");
    const perf = await page.evaluate(async () => {
        const test = window.benchTest;
        test.frames.length = 0;
        test.state.vessels.glass.bubbles = 0.64;
        await new Promise((r) => setTimeout(r, 2200));
        test.state.vessels.glass.bubbles = 0;
        const times = test.frames.slice();
        const duration = times.at(-1)! - times[0]!;
        return {
            frames: times.length,
            hz: Math.round((1000 * (times.length - 1)) / duration),
            maxFrameGapMs: Math.round(Math.max(...times.slice(1).map((x, i) => x - times[i]!))),
        };
    });
    assert(perf.frames > 3, "animated surface did not render");
    await page.waitForTimeout(240);
    const count = await page.evaluate(() => window.benchTest.frames.length);
    await page.waitForTimeout(180);
    assert.equal(await page.evaluate(() => window.benchTest.frames.length), count, "stationary scene did not sleep");
    console.log("Stable live GL handles after replacement cycles", before, "Animated rendering at 820×530", perf);
}

// --stress repeats a realistic mix of holds and releases for over a minute.
// JS heap and GL handles are separate measurements. Neither is video RAM.
async function sustainedUse(page: Page) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Performance.enable");
    const metrics = async () => {
        await cdp.send("HeapProfiler.collectGarbage");
        const { metrics } = await cdp.send("Performance.getMetrics");
        return Object.fromEntries(metrics.filter((m) => ["JSHeapUsedSize", "Nodes", "Documents"].includes(m.name)).map((m) => [m.name, m.value]));
    };
    const round = () =>
        page.evaluate(async () => {
            const test = window.benchTest;
            const commands: [Action, VesselId, ("bottle" | VesselId)?][] = [
                ["measure", "jigger", "bottle"],
                ["transfer", "shaker", "jigger"],
                ["shake", "shaker"],
                ["doubleStrain", "glass", "shaker"],
                ["stir", "mixing"],
                ["muddle", "glass"],
                ["blend", "blender"],
                ["dryShake", "shaker"],
                ["layer", "glass", "bottle"],
            ];
            const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
            test.frames.length = 0;
            const start = performance.now();
            for (const [action, to, from] of commands) {
                test.state.target = to;
                test.act({ action, to, from, live: true });
                await delay(671);
                test.state.cue = undefined;
                await delay(343);
            }
            const elapsed = performance.now() - start;
            const intervals = test.frames
                .slice(1)
                .map((x, i) => x - test.frames[i]!)
                .sort((a, b) => a - b);
            const result = {
                handles: test.resources(),
                duration: Math.round(elapsed),
                frames: test.frames.length,
                p95: Math.round(intervals[Math.floor(intervals.length * 0.95)]!),
            };
            test.frames.length = 0;
            return result;
        });
    const initial = await round();
    const before = await metrics();
    let frames = 0,
        ms = 0;
    const gaps = [];
    for (let i = 0; i < 8; i++) {
        const sample = await round();
        assert.deepEqual(sample.handles, initial.handles, "live GL objects changed over a full cycle");
        frames += sample.frames;
        ms += sample.duration;
        gaps.push(sample.p95);
    }
    const after = await metrics();
    await cdp.detach();
    console.log("72 holds and releases after warm-up", { ms, frames, hz: Math.round((frames * 1000) / ms), p95ByCycleMs: gaps, before, after, handles: initial.handles });
}

async function inspectModels(page: Page) {
    await page.evaluate(() => (window.benchTest.display.model = "martini"));
    await page.locator(".exhibit canvas").waitFor();
    const hint = page.locator(".exhibit__hint");
    assert.match(await hint.innerText(), /旋转/);
    await page.evaluate(() => window.benchTest.language("en-US"));
    assert.match(await hint.innerText(), /rotate/);
    assert.equal(await page.getByRole("button", { name: "Reset view" }).count(), 1);
    await page.evaluate(() => window.benchTest.language("zh-CN"));
    assert.match(await hint.innerText(), /旋转/);
    for (const id of ids) {
        const previous = await page.evaluate(() => window.benchTest.frames.length);
        await page.evaluate((model) => (window.benchTest.display.model = model), id);
        await nextFrame(page);
        assert((await page.evaluate(() => window.benchTest.frames.length)) > previous, "no view rendered for " + id);
        const error = await page.locator("canvas").evaluate((node) => (node as HTMLCanvasElement).getContext("webgl2")!.getError());
        assert.equal(error, 0, "WebGL error for " + id);
    }
    const before = await page.locator("canvas").screenshot();
    await page.locator(".exhibit__canvas").press("ArrowRight");
    await nextFrame(page);
    assert(!before.equals(await page.locator("canvas").screenshot()), "rotation did not change the view");
    await page.evaluate(() => (window.benchTest.state.mode = "simple"));
    await page.locator(".exhibit__drawing").waitFor();
    assert.equal(await hint.innerText(), "轮廓示意");
    await page.evaluate(() => window.benchTest.language("en-US"));
    assert.equal(await hint.innerText(), "Outline view");
    await page.evaluate(async () => {
        await window.benchTest.language("zh-CN");
        window.benchTest.state.mode = "auto";
        window.benchTest.display.model = undefined;
    });
    await page.locator(".bar-scene canvas").waitFor();
}

async function inspectGarnish(page: Page) {
    const ids = [
        "lemon",
        "lime",
        "orange",
        "twist",
        "mint",
        "cherry",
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
    ] as const;
    for (const id of ids) {
        const count = await page.evaluate((id) => {
            const { state, frames } = window.benchTest;
            state.garnish = id;
            state.vessels.glass.garnish = [id];
            return frames.length;
        }, id);
        await page.waitForFunction((prev) => window.benchTest.frames.length > prev, count);
        assert.equal(await page.evaluate(() => document.querySelector("canvas")!.getContext("webgl2")!.getError()), 0, "Garnish " + id);
    }
    await page.evaluate((ids) => {
        const { state } = window.benchTest;
        state.mode = "simple";
        state.vessels.glass.garnish = [...ids];
    }, ids);
    await page.locator(".bench-plan").waitFor();
    for (const id of ids) assert(await page.locator('[data-garnish="' + id + '"]').count(), "Missing simple garnish " + id);
    await page.evaluate(() => {
        const { state } = window.benchTest;
        state.vessels.glass.garnish = [];
        state.garnish = "lime";
        state.mode = "auto";
    });
    await page.locator('[data-mode="3d"] canvas').waitFor();
}

async function photographs(page: Page) {
    assert(await page.evaluate(async () => (await window.benchTest.snapshot()) === null), "unfinished glass was exported");
    for (const mode of ["auto", "simple"] as const) {
        await page.evaluate((mode) => {
            const { state } = window.benchTest;
            state.mode = mode;
            state.finished = true;
            state.view = "top";
            state.glass = "rocks";
            state.vessels.glass = { capacity: 250, ml: 195, color: "#d51b2b", opacity: 0.93, garnish: ["orange"] };
        }, mode);
        await page.locator(mode === "auto" ? ".bar-scene canvas" : ".bench-plan").waitFor();
        await nextFrame(page);
        const capture = () =>
            page.evaluate(async () => {
                const test = window.benchTest;
                const state = JSON.stringify(test.state);
                const live = document.querySelector("canvas");
                const dimensions = [live?.width, live?.height].join(",");
                const blob = await test.snapshot();
                if (!blob) throw new Error("Missing finished drink photo");
                const image = await createImageBitmap(blob);
                const ctx = new OffscreenCanvas(70, 70).getContext("2d")!;
                ctx.drawImage(image, 0, 0, 70, 70);
                const data = ctx.getImageData(30, 38, 10, 8).data;
                let redMinusGreen = 0;
                for (let n = 0; n < data.length; n += 4) redMinusGreen += data[n]! - data[n + 1]!;
                // The highball spans the middle of both 70 px previews.
                // Sample inside each band, away from the rim and glass edges.
                const band = (y: number) => {
                    const pixels = ctx.getImageData(33, y, 4, 1).data;
                    const mean = (i: number) => (pixels[i]! + pixels[i + 4]! + pixels[i + 8]! + pixels[i + 12]!) / 4;
                    return { red: mean(0), green: mean(1), blue: mean(2) };
                };
                const size = [image.width, image.height];
                image.close();
                return {
                    size,
                    type: blob.type,
                    redMinusGreen,
                    bands: { top: band(27), middle: band(36), bottom: band(48) },
                    unchanged: state === JSON.stringify(test.state) && live === document.querySelector("canvas") && dimensions === [live?.width, live?.height].join(","),
                    gl: test.resources(),
                };
            });
        const first = await capture();
        assert.equal(first.type, "image/jpeg");
        assert.deepEqual(first.size, [900, 900]);
        assert(first.redMinusGreen > 0 && first.unchanged);
        await page.evaluate(() => (window.benchTest.state.vessels.glass.color = "#179d54"));
        await nextFrame(page);
        const updated = await capture();
        assert(updated.redMinusGreen < 0 && updated.unchanged, "photo failed to capture changed liquid");
        assert.deepEqual(updated.gl, first.gl, "taking photos leaked WebGL resources");

        await page.evaluate(() => {
            const state = window.benchTest.state;
            state.glass = "highball";
            state.vessels.glass = { ml: 270, capacity: 300, color: "#ff7f12", opacity: 0.94, gradient: { top: "#ffb80f", bottom: "#c20d08", fraction: 0.1 } };
        });
        await nextFrame(page);
        const pool = (await capture()).bands;
        assert(pool.top.green - pool.bottom.green > 55, mode + " lost the dark syrup at the foot");
        await page.evaluate(() => {
            delete window.benchTest.state.vessels.glass.gradient;
        });
        await nextFrame(page);
        const mixed = (await capture()).bands;
        assert(Math.abs(mixed.top.green - mixed.bottom.green) < 35, mode + " retained a gradient after mixing");
        await page.evaluate(() => {
            window.benchTest.state.vessels.glass.layers = [
                { color: "#250e05", ml: 90, opacity: 0.91 },
                { color: "#e8b881", ml: 90, opacity: 0.99 },
                { color: "#f39b09", ml: 90, opacity: 0.77 },
            ];
        });
        await nextFrame(page);
        const stacked = (await capture()).bands;
        assert(stacked.middle.blue - stacked.top.blue > 55, mode + " lost the cream layer");
        assert(stacked.top.red - stacked.bottom.red > 95, mode + " lost the coffee base");
    }
    await page.evaluate(() => {
        const { state } = window.benchTest;
        state.finished = false;
        state.view = "front";
        state.mode = "auto";
    });
    await page.locator('[data-mode="3d"] canvas').waitFor();
}

try {
    const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL, headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 820, height: 530 }, reducedMotion: "no-preference" });
        await open(page);
        assert.equal(await page.locator(".bar-scene").getAttribute("data-mode"), "3d");
        const jigger = page.locator('[data-item="jigger"]');
        assert.match(await jigger.innerText(), /量酒器/);
        await page.evaluate(() => window.benchTest.language("en-US"));
        assert.match(await jigger.innerText(), /Jigger/);
        assert.match((await page.locator(".bar-scene").getAttribute("aria-label"))!, /Virtual bar/);
        await page.evaluate(() => window.benchTest.language("zh-CN"));
        assert.match(await jigger.innerText(), /量酒器/);
        await orbitAndPick(page);
        await lessonTest(page, true);
        await cancelledPour(page);
        await pointerTest(page);
        await soundTest(page);
        await heldActions(page);
        await resourceTest(page);
        if (process.argv.includes("--stress")) await sustainedUse(page);
        await inspectModels(page);
        await inspectGarnish(page);
        await photographs(page);
        for (let i = 0; i < 3; i++) {
            const contextReleased = await page.evaluate(async () => {
                const ctx = document.querySelector("canvas")!.getContext("webgl2")!;
                window.benchTest.display.mounted = false;
                await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
                return ctx.isContextLost();
            });
            assert(contextReleased, "previous WebGL context still active");
            await page.evaluate(() => (window.benchTest.display.mounted = true));
            await page.locator("canvas").waitFor();
        }
        await page.evaluate(() => document.querySelector("canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext());
        await page.locator('[data-mode="simple"] svg').waitFor();
        await page.setViewportSize({ width: 400, height: 480 });
        await nextFrame(page);
        await lessonTest(page, false);
        await page.evaluate(() => (window.benchTest.events.length = 0));
        await pointerTest(page);
        await page.waitForTimeout(350);
        await page.evaluate(() => (window.benchTest.state.view = "close"));
        await page.waitForFunction(() => document.querySelectorAll(".bar-scene button").length === 1);
        await page.evaluate(() => (window.benchTest.state.view = "top"));
        await page.locator('[data-item="bottle"]').waitFor();
        await page.evaluate(() => (window.benchTest.state.mode = "3d"));
        await page.locator('[data-mode="3d"] canvas').waitFor();
        await page.close();
        await startupFailures(browser);
        assert.deepEqual(errors, []);
        console.log(
            "Verified both locales, pointer, cancellation and keyboard input, read-only playback, press, sound, mute, 5 held actions, isolated demo, " +
                ids.length +
                " models, 16 garnishes and 900 px JPEGs in both views, remount, missing 3D chunk and WebGL loss recovery.",
        );
    } finally {
        await browser.close();
    }
} finally {
    await server.close();
}
