// Browser timings on a private, empty Compose project. Does not set a pass/fail speed budget.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import { enter } from "./journeys.ts";

const stress = process.argv.includes("--stress");
const target = new URL(process.env.BAR_TEST_URL || "http://localhost:18082");
assert(["127.0.0.1", "localhost"].includes(target.hostname) && target.port && target.protocol === "http:");
const browser = await chromium.launch({ channel: process.env.BAR_BROWSER, args: ["--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext({ baseURL: target.origin, locale: "zh-CN", viewport: { width: 1440, height: 960 }, serviceWorkers: "block" });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);
const problems: string[] = [];
p.on("pageerror", (e) => problems.push(e.message));
p.on("response", (r) => {
    const u = new URL(r.url());
    if (u.protocol.startsWith("http") && (u.origin !== target.origin || r.status() >= 400)) problems.push(r.status() + " " + u.pathname);
});
const duration = (start: number) => Math.round(performance.now() - start);
function stats(samples: number[]) {
    const sorted = [...samples].sort((a, b) => a - b);
    const at = (q: number) => sorted[Math.ceil(sorted.length * q) - 1];
    return { n: samples.length, median: at(0.5), p95: at(0.95), max: sorted.at(-1) };
}
try {
    await p.goto("/login");
    await p.locator("#email").waitFor();
    await p.waitForFunction(() => performance.getEntriesByName("first-contentful-paint").length > 0);
    const login = await p.evaluate(async () => {
        await document.fonts.ready;
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        const fcp = performance.getEntriesByName("first-contentful-paint")[0]!;
        const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
        const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
        const assets = resources.filter((r) => new URL(r.name).pathname.startsWith("/assets/"));
        return {
            fcpMs: Math.round(fcp.startTime),
            domReadyMs: Math.round(nav.domContentLoadedEventEnd),
            bytes: [nav, ...resources].reduce((n, e) => n + e.transferSize, 0),
            assetBytes: assets.reduce((n, e) => n + e.encodedBodySize, 0),
            decodedAssetBytes: assets.reduce((n, e) => n + e.decodedBodySize, 0),
        };
    });
    await enter(p, { email: "performance-" + randomUUID() + "@example.test", password: randomUUID() + "T9a!" });
    const start = performance.now();
    await p.goto("/cocktails", { waitUntil: "domcontentloaded" });
    const card = p.locator(".cocktail-grid-item").first();
    await card.waitFor();
    const catalogMs = duration(start);
    await p.keyboard.press("Control+k");
    const input = p.locator(".site-autocomplete input[type=search]");
    await input.waitFor();
    const queries = [
        ["玛格丽特", "玛格丽特"],
        ["Gin and Tonic", "金汤力"],
        ["拉莫斯金菲士", "拉莫斯金菲士"],
        ["Whisky Sour", "威士忌酸"],
        ["Pina Colada", "椰林飘香"],
    ] as const;
    const searchUi: number[] = [],
        searchHttp: number[] = [];
    for (let repeat = 0; repeat < 5; repeat++) {
        for (const [q, title] of queries) {
            const sent = p.waitForResponse(
                (r) => new URL(r.url()).pathname.endsWith("/multi-search") && r.request().method() === "POST" && r.request().postDataJSON().queries[0].q === q,
            );
            const t = performance.now();
            await input.fill(q);
            const response = await sent;
            await response.finished();
            await p.waitForFunction((wanted) => document.querySelector(".site-autocomplete__results a b")?.textContent?.trim() === wanted, title);
            searchUi.push(duration(t));
            searchHttp.push(Math.round(response.request().timing().responseEnd));
        }
    }
    await input.press("Escape");
    await input.waitFor({ state: "hidden" });
    const visits = [];
    const origin = await p.evaluate(() => performance.timeOrigin);
    for (let i = 0; i < (stress ? 60 : 12); i++) {
        const t = performance.now();
        await card.click();
        const simulate = p.getByTestId("simulate");
        // A canvas can be present while the first shader is still compiling.
        // Measure on the browser clock, independently of Playwright polling.
        await simulate.evaluate((button) => {
            performance.clearMeasures("bar-frame");
            button.addEventListener("click", () => {
                const start = performance.now();
                function checkScene() {
                    const scene = document.querySelector('.bar-scene[data-mode="3d"]');
                    if (!scene?.querySelector(".bar-scene__marker")) {
                        requestAnimationFrame(checkScene);
                        return;
                    }
                    const gl = scene.querySelector("canvas")!.getContext("webgl2")!;
                    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
                    gl.flush();
                    const checkFrame = () => {
                        const status = gl.clientWaitSync(fence, 0, 0);
                        if (status === gl.TIMEOUT_EXPIRED) return requestAnimationFrame(checkFrame);
                        gl.deleteSync(fence);
                        if (status === gl.WAIT_FAILED) throw Error("First frame GPU wait failed");
                        performance.measure("bar-frame", { start });
                    };
                    requestAnimationFrame(checkFrame);
                }
                requestAnimationFrame(checkScene);
            }, { once: true, capture: true });
        });
        await simulate.click();
        await p.locator('.bar-scene[data-mode="3d"] canvas').first().waitFor();
        await p.locator('[data-testid="execute-step"]:enabled').waitFor();
        const readyMs = duration(t);
        const measured = await p.waitForFunction(() => performance.getEntriesByName("bar-frame")[0]?.duration);
        const firstFrameMs = Math.round(await measured.jsonValue());
        await measured.dispose();
        await p.getByTestId("execute-step").click();
        await p.locator('.current-step progress[value="1"]').waitFor();
        await p.goBack();
        await p.goBack();
        await card.waitFor();
        await p.locator(".bar-scene").waitFor({ state: "detached" });
        await p.evaluate(async () => {
            await document.fonts.ready;
            await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        });
        assert.equal(await p.evaluate(() => performance.timeOrigin), origin, "The app reloaded during a route change");
        await cdp.send("HeapProfiler.collectGarbage");
        const heap = await cdp.send("Runtime.getHeapUsage");
        const dom = await cdp.send("Memory.getDOMCounters");
        visits.push({ readyMs, firstFrameMs, heapMiB: Math.round(heap.usedSize / 10485.76) / 100, nodes: dom.nodes, listeners: dom.jsEventListeners });
        console.log(i + 1, visits.at(-1));
    }
    const report = {
        browser: browser.version(),
        login,
        catalogMs,
        searchUiMs: stats(searchUi),
        searchHttpMs: stats(searchHttp),
        studioReadyMs: stats(visits.map((v) => v.readyMs)),
        studioFirstFrameMs: stats(visits.map((v) => v.firstFrameMs)),
        visits,
        problems,
    };
    assert.deepEqual(problems, []);
    console.log(report);
    if (process.argv.includes("--report")) {
        mkdirSync(new URL("../test-results/", import.meta.url), { recursive: true });
        writeFileSync(new URL(stress ? "../test-results/performance-long.json" : "../test-results/performance.json", import.meta.url), JSON.stringify(report, null, 2) + "\n");
    }
} finally {
    await browser.close();
}
