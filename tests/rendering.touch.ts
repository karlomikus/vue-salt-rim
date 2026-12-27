// Node 24. Exercise Chromium's touch input path on a scrollable mobile document.
import assert from "node:assert/strict";
import path from "node:path";
import { chromium, type CDPSession, type Page } from "@playwright/test";
import { createSceneServer } from "./rendering.server.ts";
import { touch, move, type Point } from "./touch.ts";
import type { SceneItem } from "../src/simulation/rendering/types";

type Mode = "3d" | "simple";
const screenshots = process.env.RENDERING_SHOTS;
const failures: string[] = [];
const { server, url } = await createSceneServer(5264);

async function settled(page: Page) {
    // On a high-refresh display two RAF callbacks can fit inside a single
    // idle ice animation tick. Wait for the next actual layout.
    await page.evaluate(
        () =>
            new Promise<void>((resolve) => {
                const after = performance.now() + 35;
                requestAnimationFrame(function ready(now) {
                    if (now >= after) resolve();
                    else requestAnimationFrame(ready);
                });
            }),
    );
}

// Inspect actual hit boxes after fonts, zoom and projected 3D positions
// have been applied. A covered caption can silently send a tap to its neighbour.
async function inspect(page: Page) {
    return page.evaluate(() => {
        const scene = document.querySelector(".bar-scene")!.getBoundingClientRect();
        const buttons = [...document.querySelectorAll<HTMLElement>(".bar-scene button[data-item]")];
        const boxes = buttons.map((b) => ({ item: b.dataset.item!, rect: b.getBoundingClientRect() }));
        const faults: string[] = [];
        for (const [i, { item, rect: a }] of boxes.entries()) {
            if (a.left < scene.left - 0.5 || a.right > scene.right + 0.5 || a.top < scene.top || a.bottom > scene.bottom + 0.5) faults.push(item + " outside scene");
            if (a.height < 24 || a.width < 24) faults.push(item + " below 24px");
            const amount = buttons[i]!.querySelector("b")?.getBoundingClientRect();
            if (amount && (amount.left < a.left || amount.right > a.right)) faults.push(item + " clipped volume");
            for (const [x, y] of [
                [0.5, 0.5],
                [0.15, 0.5],
                [0.85, 0.5],
                [0.5, 0.12],
                [0.5, 0.88],
            ] as const) {
                const hit = document.elementFromPoint(a.left + a.width * x, a.top + a.height * y)?.closest("[data-item]");
                if (hit !== buttons[i]) faults.push(item + " tap covered");
            }
            for (const { item: other, rect: b } of boxes.slice(i + 1)) {
                const dx = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                const dy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                if (dx > 0.5 && dy > 0.5) faults.push(item + "/" + other + " overlap " + Math.ceil(dx) + "×" + Math.ceil(dy));
            }
        }
        return { faults, count: buttons.length };
    });
}

async function practice(page: Page, cdp: CDPSession, width: number, mode: Mode) {
    const key = "touch-" + width + "-" + mode;
    const startErrors = failures.length;
    const check = (ok: boolean, description: string) => {
        if (!ok) failures.push(key + ": " + description);
    };
    const scene = page.locator(".bar-scene");
    const shot = async (step: string) => {
        if (screenshots) await scene.screenshot({ path: path.join(screenshots, key + "-" + step + ".png") });
    };
    const records = () => page.evaluate(() => window.benchTest.events.splice(0));
    const marker = (item: SceneItem) => page.locator('[data-item="' + item + '"]');
    const center = async (item: SceneItem, body = false): Promise<Point> => {
        const box = (await marker(item).boundingBox())!;
        if (!body) return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        // Aim within the visible object, above its foot and below its opening.
        const raise = item === "bottle" ? 0.14 : item === "ice" || item === "garnish" ? 0.023 : 0.066;
        return { x: box.x + box.width / 2, y: box.y - 4 - (width - 26) * raise };
    };
    const rate = width === 360 ? 4 : 1;
    await cdp.send("Emulation.setCPUThrottlingRate", { rate });
    await page.setViewportSize({ width, height: width * 2 + 60 });
    await page.evaluate((mode) => {
        const { state } = window.benchTest;
        state.mode = mode;
        state.target = "jigger";
        state.glass = "coupe";
        state.bottle = { name: "意大利杏仁利口酒", kind: "liqueur", color: "#be8229" };
        state.garnish = "lime";
        state.ice = "cube";
        state.tool = "boston";
        state.view = "front";
        for (const v of Object.values(state.vessels)) Object.assign(v, { ml: 0, iceMl: 0, ice: undefined, garnish: undefined });
        window.scrollTo(0, 44);
    }, mode);
    await page.locator('[data-mode="' + mode + '"] [data-item="glass"]').waitFor();
    await settled(page);
    await page.waitForTimeout(240);
    await records();
    const scroll = await page.evaluate(() => window.scrollY);
    const ordinary = await inspect(page);
    check(ordinary.count === 7 && !ordinary.faults.length, "default " + ordinary.faults.join(", "));
    await shot("front");
    const items = ["bottle", "jigger", "glass", "shaker", "ice", "tool", "garnish"] as const;
    for (const item of items) {
        const p = await center(item);
        await page.touchscreen.tap(p.x, p.y);
        check((await records()).join() === "pick:" + item, "tap " + item);
    }
    const over = await center("jigger", true);
    const high = { ...over, y: over.y - 40 };
    await move(cdp, await center("bottle", true), over);
    await page.waitForFunction(() => window.benchTest.events.includes("pour:jigger"), undefined, { timeout: 4000 });
    await touch(cdp, "touchMove", high);
    await page.waitForTimeout(320);
    check((await page.evaluate(() => window.benchTest.events.join())) === "pour:jigger", "moving over the same vessel restarted the pour");
    // The component emits only a target. Supply the resulting volume
    // through its real public prop, without a server, account or stock mutation.
    const readouts = await page.evaluate(async () => {
        const { state } = window.benchTest;
        const latency: number[] = [];
        if (state.cue?.to !== "jigger") return latency;
        for (const ml of [5, 12, 21, 30]) {
            const t = performance.now();
            state.vessels.jigger.ml = ml;
            while (document.querySelector('[data-item="jigger"] b')?.textContent !== ml + " ml") {
                if (performance.now() - t > 1000) return latency;
                await new Promise((r) => requestAnimationFrame(r));
            }
            latency.push(Math.round(performance.now() - t));
            await new Promise((r) => setTimeout(r, 60));
        }
        return latency;
    });
    check(readouts.length === 4, "jigger volume readout");
    await shot("pour");
    await touch(cdp, "touchEnd");
    let log = await records();
    check(log.join() === "pour:jigger,pour:null", "pour/release " + log.join());
    await page.waitForTimeout(350);
    check(!(await page.evaluate(() => window.benchTest.state.cue)), "pour continued after release");
    await move(cdp, await center("bottle"), await center("jigger"));
    await page.waitForTimeout(190);
    await touch(cdp, "touchCancel");
    log = await records();
    check(log.join() === "pour:jigger,pour:null" && !(await page.evaluate(() => window.benchTest.state.cue)), "cancel label pour " + log.join());
    await page.waitForTimeout(350);
    await move(cdp, await center("ice"), await center("glass", true));
    await touch(cdp, "touchCancel");
    check(!(await records()).length, "cancelled ice generated a drop");
    for (const from of ["jigger", "ice", "garnish"] as const) {
        for (const body of [true, false]) {
            await move(cdp, await center(from, body), await center("glass", body));
            await touch(cdp, "touchEnd");
            log = await records();
            check(log.join() === "drop:" + from + ":glass", (body ? "body " : "label ") + from + "→glass " + log.join());
            if (body || !log.includes("drop:" + from + ":glass")) continue;
            const id = await page.evaluate((source) => {
                const test = window.benchTest;
                const { vessels } = test.state;
                test.state.target = "glass";
                if (source === "jigger") {
                    vessels.glass.ml = vessels.jigger.ml;
                    vessels.jigger.ml = 0;
                    return test.act({ action: "transfer", to: "glass", from: "jigger" });
                }
                if (source === "ice") Object.assign(vessels.glass, { ice: "cube", iceMl: 51 });
                else vessels.glass.garnish = ["lime"];
                return test.act({ action: source, to: "glass" });
            }, from);
            await page.waitForFunction((id) => window.benchTest.events.includes("done:" + id), id, { timeout: 6000 });
            await page.waitForTimeout(180);
            await records();
        }
    }
    check((await page.evaluate(() => window.scrollY)) === scroll, "document scrolled during gesture");
    await shot("practice");
    // Challenge the caption layout with every vessel present, including decimals.
    await page.evaluate(() => {
        const { vessels } = window.benchTest.state;
        vessels.glass.ml = 153.2;
        vessels.jigger.ml = 22.5;
        vessels.shaker.ml = 111.5;
        vessels.mixing.ml = 134.3;
        vessels.blender.ml = 521.8;
    });
    await settled(page);
    for (const view of ["front", "top"] as const) {
        await page.evaluate((view) => (window.benchTest.state.view = view), view);
        await settled(page);
        const dense = await inspect(page);
        check(dense.count === 9 && !dense.faults.length, "loaded " + view + " " + dense.count + " " + dense.faults.join(", "));
        await shot("dense-" + view);
    }
    console.log(JSON.stringify({ width, mode, rate, readouts, errors: failures.slice(startErrors) }));
}

async function loseContextWhilePouring(page: Page, cdp: CDPSession) {
    await page.evaluate(() => {
        const { state, events } = window.benchTest;
        events.length = 0;
        state.target = "jigger";
        state.view = "front";
        state.vessels.shaker.ml = state.vessels.blender.ml = state.vessels.mixing.ml = 0;
    });
    await settled(page);
    const bottle = (await page.locator('[data-item="bottle"]').boundingBox())!;
    const jigger = (await page.locator('[data-item="jigger"]').boundingBox())!;
    await move(cdp, { x: bottle.x + bottle.width / 2, y: bottle.y + 10 }, { x: jigger.x + jigger.width / 2, y: jigger.y - 42 });
    await page.waitForFunction(() => window.benchTest.events.includes("pour:jigger"), undefined, { timeout: 4000 });
    const before = await page.evaluate(() => {
        document.querySelector("canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext();
        return JSON.stringify(window.benchTest.state.vessels);
    });
    await page.locator('[data-mode="simple"] svg').waitFor();
    await touch(cdp, "touchEnd");
    assert.equal(await page.evaluate(() => JSON.stringify(window.benchTest.state.vessels)), before);
    assert.deepEqual(await page.evaluate(() => window.benchTest.events), ["pour:jigger", "pour:null"]);
    assert.equal(await page.evaluate(() => window.benchTest.state.cue), undefined);
    assert.equal(await page.locator(".is-dragging").count(), 0);
}

try {
    const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL, headless: true });
    try {
        const page = await browser.newPage({ isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: "no-preference" });
        page.on("pageerror", (e) => failures.push(e.message));
        page.on("console", (e) => {
            if (e.type() === "error") failures.push(e.text());
        });
        const cdp = await page.context().newCDPSession(page);
        await page.goto(new URL("__render", url).href);
        await page.locator('[data-mode="3d"] [data-item="glass"]').waitFor();
        // StudioView's mobile shell has 12px gutters, a 1px border and
        // min-height: min(69vw,420px). Keep real space to scroll on both sides.
        await page.addStyleTag({ content: "#root { width:calc(100% - 26px); height:min(69vw,420px)!important; margin:104px auto 1100px } #root .bar-scene { min-height:0 }" });
        for (const mode of ["3d", "simple"] as const) {
            for (const width of [320, 360, 390, 430]) await practice(page, cdp, width, mode);
            if (mode === "3d") await loseContextWhilePouring(page, cdp);
        }
        // A simple lesson is entirely passive. Readers can swipe on its
        // illustration to reach the next paragraph without finding a gutter.
        await page.evaluate(() => {
            window.benchTest.state.readonly = true;
            window.scrollTo(0, 44);
        });
        await settled(page);
        const before = await page.evaluate(() => window.scrollY);
        await move(cdp, { x: 192, y: 310 }, { x: 192, y: 142 });
        await page.waitForTimeout(180);
        await touch(cdp, "touchEnd");
        await page.waitForTimeout(180);
        if ((await page.evaluate(() => window.scrollY)) <= before + 10) failures.push("read-only simple lesson trapped the swipe");
        // Native momentum can outlive scrollTo, so perform the large swipe
        // only after the other viewports have been measured.
        const outside = await page.evaluate(() => window.scrollY);
        await move(cdp, { x: 215, y: 681 }, { x: 215, y: 530 });
        await touch(cdp, "touchEnd");
        await page.waitForTimeout(150);
        if ((await page.evaluate(() => window.scrollY)) <= outside + 10) failures.push("page outside the scene failed to scroll");
        const retired = await page.evaluate(() => window.benchTest.retirement());
        assert.equal(retired.lost, retired.contexts);
        assert.deepEqual(retired.valid, { buffers: 0, textures: 0, programs: 0 });
        assert.deepEqual(failures, []);
    } finally {
        await browser.close();
    }
} finally {
    await server.close();
}
