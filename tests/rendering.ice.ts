// Test real movement, the isolated rehearsal and retained ice in both views.
import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "@playwright/test";
import { createSceneServer } from "./rendering.server.ts";
import { iceAmount } from "../src/simulation/core/ice.ts";

const { server, url } = await createSceneServer(5265);
const shots = process.env.RENDERING_SHOTS;
const errors: string[] = [];
try {
    const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL, headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 744, height: 488 }, reducedMotion: "no-preference" });
        page.on("pageerror", (e) => errors.push(e.message));
        page.on("console", (e) => {
            if (e.type() === "error" || /GL_INVALID|WebGL.*error/i.test(e.text())) errors.push(e.text());
        });
        await page.goto(new URL("__render", url).href);
        await page.locator('[data-mode="3d"] [data-item="ice"]').waitFor();
        const scene = page.locator(".bar-scene");
        const done = async (id: number) => {
            await page.waitForFunction((n) => window.benchTest.events.includes("done:" + n), id, { timeout: 8000 });
        };
        for (const mode of ["3d", "simple"] as const) {
            await page.setViewportSize({ width: 744, height: 488 });
            const capture = async (step: string) => {
                if (shots) await scene.screenshot({ path: path.join(shots, "ice-" + mode + "-" + step + ".png") });
            };
            await page.evaluate((mode) => {
                const { state } = window.benchTest;
                if (mode === "simple") state.mode = mode;
                state.target = "glass";
                state.ice = "block";
                state.glass = "rocks";
                state.view = "front";
                state.finished = false;
                state.bottle = { name: "威士忌", kind: "spirit", color: "#a56620" };
                state.vessels.glass = { capacity: 250, ml: 80, color: "#b66d22" };
                state.vessels.shaker = { capacity: 750, ml: 0, color: "#d79443" };
            }, mode);
            await page.locator('[data-mode="' + mode + '"] [data-item="glass"]').waitFor();
            await page.waitForTimeout(160);
            await capture("plate");
            const demo = await page.evaluate(() => {
                const { vessels } = window.benchTest.state;
                return window.benchTest.act({ action: "ice", to: "glass", demo: { ...vessels, glass: { ...vessels.glass, ice: "block", iceMl: 53 } } });
            });
            await page.waitForFunction(() => window.benchTest.displayed()?.glass.iceMl === 53, undefined, { timeout: 4000 });
            assert.equal(await page.evaluate(() => window.benchTest.state.vessels.glass.iceMl), undefined);
            await done(demo);
            await page.waitForFunction(() => !window.benchTest.displayed()?.glass.iceMl);
            const add = await page.evaluate((ml) => {
                const test = window.benchTest;
                Object.assign(test.state.vessels.glass, { ice: "block", iceMl: ml });
                return test.act({ action: "ice", to: "glass" });
            }, iceAmount("block"));
            await page.waitForTimeout(280);
            await capture("pickup");
            await done(add);
            await page.waitForTimeout(970);
            assert.equal(await page.evaluate(() => window.benchTest.displayed()?.glass.iceMl), 65);
            await page.evaluate(() => (window.benchTest.state.view = "close"));
            await page.waitForTimeout(120);
            await capture("block");
            if (mode === "simple") {
                const one = page.locator(".bench-plan rect[rx]");
                assert.equal(await one.count(), 1);
                assert(Number(await one.getAttribute("width")) > 3.9);
            }
            await page.evaluate(() => (window.benchTest.state.view = "top"));
            await page.waitForTimeout(120);
            await capture("top");
            await page.evaluate(() => {
                const { state } = window.benchTest;
                state.view = "front";
                state.ice = "cube";
                state.vessels.shaker = { capacity: 750, ml: 112, color: "#d79443", ice: "cube", iceMl: 80 };
                state.vessels.glass = { capacity: 250, ml: 0, color: "#d79443" };
            });
            await page.waitForTimeout(390);
            const pour = await page.evaluate(() => {
                const { state, act } = window.benchTest;
                state.vessels.glass.ml = state.vessels.shaker.ml;
                state.vessels.shaker.ml = 0;
                return act({ action: "strain", from: "shaker", to: "glass" });
            });
            await page.waitForFunction(
                () => {
                    const v = window.benchTest.displayed();
                    return v && v.shaker.ml < 90 && v.shaker.ml > 1 && v.shaker.iceMl === 80 && Math.abs(v.glass.ml + v.shaker.ml - 112) < 0.0001;
                },
                undefined,
                { timeout: 2800 },
            );
            await capture("strain");
            await done(pour);
            await page.waitForTimeout(1250);
            await capture("remaining");
            const result = await page.evaluate(() => {
                const v = window.benchTest.displayed()!;
                return [v.shaker.ml, v.shaker.iceMl, v.glass.ml, v.glass.iceMl ?? 0];
            });
            assert.deepEqual(result, [0, 80, 112, 0]);
            await page.evaluate(() => {
                const { state } = window.benchTest;
                state.target = "shaker";
                state.view = "top";
            });
            await page.waitForTimeout(150);
            if (mode === "3d") {
                for (let i = 0; i < 4; i++) await scene.press("ArrowUp");
            }
            await page.waitForTimeout(130);
            await capture("remaining-top");
            assert.equal(await page.evaluate(() => document.querySelector("canvas")?.getContext("webgl2")?.getError() ?? 0), 0);
            console.log(mode, "demo 53, single block 65, liquid and ice after strain", result);
            await page.evaluate(() => {
                const { state } = window.benchTest;
                state.view = "close";
                state.target = "glass";
                state.ice = "crushed";
                state.glass = "highball";
                state.vessels.glass = { capacity: 330, ml: 145, color: "#c78430", ice: "block", iceMl: 65 };
                state.vessels.shaker = { capacity: 750, ml: 0, color: "#d79443" };
            });
            await page.waitForTimeout(1400);
            const cap = await page.evaluate(() => {
                const test = window.benchTest;
                Object.assign(test.state.vessels.glass, { iceMl: 110, iceMix: { block: 65, crushed: 45 } });
                return test.act({ action: "ice", to: "glass" });
            });
            await done(cap);
            await page.waitForTimeout(1080);
            assert.deepEqual(await page.evaluate(() => window.benchTest.displayed()?.glass.iceMix), { block: 65, crushed: 45 });
            await capture("mixed");
            await page.evaluate(() => (window.benchTest.state.view = "top"));
            await page.waitForTimeout(180);
            await capture("mixed-top");
            await page.evaluate(() => {
                const { state } = window.benchTest;
                state.view = "close";
                state.glass = "rocks";
                state.vessels.glass = { capacity: 250, ml: 91, color: "#a96c2e", ice: "sphere", iceMl: 105, iceMix: { sphere: 78, cube: 27 } };
            });
            await page.waitForTimeout(1410);
            await capture("round-square");
            await page.evaluate(() => {
                const { state } = window.benchTest;
                state.glass = "glass-mug";
                state.vessels.glass = { capacity: 450, ml: 135, color: "#c68c48", ice: "block", iceMl: 305, iceMix: { block: 260, crushed: 45 } };
            });
            await page.waitForTimeout(1410);
            await capture("four-blocks-chips");
            assert.deepEqual(await page.evaluate(() => window.benchTest.displayed()?.glass.iceMix), { block: 260, crushed: 45 });
            if (mode === "simple") {
                assert.equal(await page.locator(".bench-plan .ice-block").count(), 4);
                assert.equal(await page.locator(".bench-plan .ice-crushed").count(), 21);
            }
            await page.setViewportSize({ width: 360, height: 300 });
            await page.evaluate(() => {
                const { state } = window.benchTest;
                state.glass = "double-rocks";
                state.vessels.glass = { capacity: 380, ml: 115, color: "#ba7747" };
            });
            const handles = [];
            for (let i = 0; i < 5; i++) {
                await page.evaluate(() => {
                    const v = window.benchTest.state.vessels.glass;
                    Object.assign(v, { ice: "sphere", iceMl: 215, iceMix: { sphere: 78, block: 65, cube: 27, crushed: 45 } });
                });
                await page.waitForFunction(() => window.benchTest.displayed()?.glass.iceMl === 215);
                await page.waitForTimeout(i === 4 ? 1350 : 115);
                if (mode === "simple") {
                    for (const kind of ["sphere", "block", "cube", "crushed"]) {
                        assert.equal(await page.locator(".bench-plan .ice-" + kind).count(), kind === "crushed" ? 21 : 1);
                    }
                }
                handles.push(await page.evaluate(() => window.benchTest.retirement().valid));
                if (i === 4) break;
                await page.evaluate(() => {
                    Object.assign(window.benchTest.state.vessels.glass, { ice: undefined, iceMl: 0, iceMix: undefined });
                });
                await page.waitForFunction(() => window.benchTest.displayed()?.glass.iceMl === 0);
                await page.waitForTimeout(90);
            }
            assert.deepEqual(handles.at(-1), handles[0], "retired ice buffers accumulated");
            await capture("mobile-four");
            await page.evaluate(() => (window.benchTest.state.finished = true));
            await page.waitForTimeout(340);
            assert.equal(await page.evaluate(async () => (await window.benchTest.snapshot())?.type), "image/jpeg");
            await capture("mobile-finished");
            assert.equal(await page.evaluate(() => document.querySelector("canvas")?.getContext("webgl2")?.getError() ?? 0), 0);
            for (let i = 0; i < 2; i++) {
                await page.evaluate(() => (window.benchTest.display.mounted = false));
                await scene.waitFor({ state: "detached" });
                await page.waitForFunction(() => {
                    const { lost, contexts } = window.benchTest.retirement();
                    return lost === contexts;
                });
                assert.deepEqual(await page.evaluate(() => window.benchTest.retirement().valid), { buffers: 0, textures: 0, programs: 0 });
                await page.evaluate(() => (window.benchTest.display.mounted = true));
                await page.locator('[data-mode="' + mode + '"]').waitFor();
                await page.waitForFunction(() => window.benchTest.displayed()?.glass.iceMl === 215);
                await page.waitForTimeout(150);
            }
            console.log(mode, "five mixed-ice loads at 360px, two unmounts with zero valid handles, handles while active", handles);
        }
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
} finally {
    await server.close();
}
