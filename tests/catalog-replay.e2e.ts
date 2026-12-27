// Real browser replay, with no mocked API calls or skipped steps.
// Run with Node 24 on an isolated local Compose instance with registration enabled.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, firefox, webkit, type Page, type Request } from "@playwright/test";
import { enter } from "./journeys.ts";
import { verifyCatalogSearch } from "./catalog-search.ts";
import type { Formula } from "../src/simulation/core/recipe";

const target = new URL(process.env.BAR_TEST_URL || "http://localhost:18085");
assert(["127.0.0.1", "localhost"].includes(target.hostname) && target.port && ["http:", "https:"].includes(target.protocol));
const all3d = process.argv.includes("--all-3d");
const full3d = all3d || process.argv.includes("--classics");
const mobileWebKit = process.argv.includes("--webkit");
const desktopFirefox = process.argv.includes("--firefox");
const smoke = mobileWebKit || desktopFirefox || process.argv.includes("--smoke");
const mode = full3d ? "3d" : "simple";
const rehearse = full3d && !all3d;
let rehearsals = 0;
const keys = (file: string) => Object.keys(JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8")));
const classics = keys("../src/academy/classics.json");
const official = keys("../resources/data/knowledge/cocktails.json");
const ids = smoke ? ["margarita", "gin-tonic", "b-52", "espresso-martini", "la-dominicana", "wiz-fizz"] : full3d && !all3d ? classics : official;
const problems: string[] = [];
const rows: { catalog_id: string; steps: number; support: string; ml: number; iceMl: number }[] = [];
const browser = mobileWebKit
    ? await webkit.launch()
    : desktopFirefox
      ? await firefox.launch()
      : await chromium.launch({ channel: process.env.BAR_BROWSER, args: ["--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext({
    baseURL: target.origin,
    locale: "zh-CN",
    viewport: mobileWebKit ? { width: 390, height: 844 } : { width: 1360, height: 900 },
    isMobile: mobileWebKit,
    hasTouch: mobileWebKit,
    reducedMotion: full3d ? "no-preference" : "reduce",
    serviceWorkers: "block",
});
ctx.setDefaultTimeout(20000);

// The manifest is obtained using the active bar already selected in the browser.
// Tokens stay in memory. Never include authentication headers in the report.
async function manifest(first: Request) {
    const headers = {
        Authorization: (await first.headerValue("authorization"))!,
        "Bar-Assistant-Bar-Id": (await first.headerValue("bar-assistant-bar-id"))!,
        Accept: "application/json",
    };
    const result = new Map<string, Formula>();
    for (let i = 1; ; i++) {
        const url = new URL("/bar/api/cocktails", target.origin);
        url.search = new URLSearchParams({ per_page: "100", page: String(i), include: "ingredients.ingredient,glass,method,utensils" }).toString();
        const res = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(60000) });
        assert.equal(res.status, 200);
        const { data, meta } = (await res.json()) as { data: Formula[]; meta: { last_page: number } };
        for (const drink of data) result.set(drink.catalog_id!, drink);
        if (i === meta.last_page) break;
    }
    assert.deepEqual([...result.keys()].sort(), [...official].sort());
    return result;
}

function readCounter(p: Page) {
    return p
        .locator("[data-vessel]")
        .evaluateAll((elements) => elements.map((e) => [e.getAttribute("data-vessel"), e.querySelector("span")?.textContent, e.getAttribute("aria-description")]));
}

async function run(p: Page, d: Formula) {
    await p.goto("/academy/studio?mode=guide&recipe=" + d.id, { waitUntil: "domcontentloaded" });
    await p.locator('.bar-scene[data-mode="' + mode + '"]').waitFor();
    const next = p.getByTestId("execute-step");
    const progress = p.locator(".current-step progress");
    assert(d.steps.length > 0);
    for (const [i, step] of d.steps.entries()) {
        // Wait for every animation. Reading progress prevents a second click from
        // silently repeating a failed action or advancing two different steps.
        await p.waitForFunction(() => document.querySelector('[data-testid="execute-step"]:enabled') !== null);
        assert.equal(await progress.getAttribute("value"), String(i));
        assert.equal(await progress.getAttribute("max"), String(d.steps.length));
        assert.equal((await p.getByTestId("next-step").textContent())!.trim(), step.description_zh.trim());
        if (rehearse) {
            const before = await readCounter(p);
            assert.equal(before.length, 5);
            await p.getByTestId("demo-step").click();
            await p.locator('[data-testid="execute-step"]:disabled').waitFor();
            await p.locator('[data-testid="execute-step"]:enabled').waitFor();
            assert.deepEqual(await readCounter(p), before, "rehearsal changed the working vessels");
            assert.equal(await progress.getAttribute("value"), String(i));
            assert.equal((await p.getByTestId("next-step").textContent())!.trim(), step.description_zh.trim());
            rehearsals++;
        }
        await next.click();
    }
    await p.locator('[data-testid="save-mix"]:enabled').waitFor();
    // A device that silently fell back to the other renderer must not pass this run.
    assert.equal(await p.locator(".bar-scene").getAttribute("data-mode"), mode);
    if (full3d) {
        const size = await p
            .locator(".bar-scene canvas")
            .first()
            .evaluate((c) => [c.clientWidth, c.clientHeight]);
        assert(size.every((side) => side > 0));
        if (!all3d && !smoke && process.argv.includes("--report")) {
            const path = fileURLToPath(new URL("../test-results/screenshots/classics/" + d.catalog_id + ".jpg", import.meta.url));
            await p.locator(".bar-scene").screenshot({ path, quality: 90 });
        }
    }
    const ml = parseFloat(await p.locator('[data-vessel="glass"] span').innerText());
    const iceText = await p.locator('[data-vessel="glass"]').getAttribute("aria-description");
    const iceMl = Number(
        Array.from((iceText ?? "").matchAll(/([\d.]+) ml/g))
            .reduce((sum, m) => sum + Number(m[1]), 0)
            .toFixed(2),
    );
    assert.equal(await p.locator('[data-vessel="glass"] .ice-mark').count(), iceText ? 1 : 0);
    assert(ml > 0);
    assert.equal(await next.count(), 0);
    const row = { catalog_id: d.catalog_id!, steps: d.steps.length, support: d.simulation, ml, iceMl };
    rows.push(row);
    return row;
}

try {
    const init = await ctx.newPage();
    const catalogRequest = init.waitForRequest((req) => new URL(req.url()).pathname === "/bar/api/cocktails" && !!req.headers()["bar-assistant-bar-id"], { timeout: 180000 });
    const [first] = await Promise.all([catalogRequest, enter(init, { email: "catalog-" + randomUUID() + "@example.test", password: randomUUID() + "Ba!" })]);
    const drinks = await manifest(first);
    if (smoke && !mobileWebKit) {
        await verifyCatalogSearch(init);
        console.log("Verified exact bilingual matches via Meilisearch and the native API");
    }
    await init.goto("/academy/studio");
    await init.locator(".sound-tools select").selectOption(mode);
    await init.locator('.bar-scene[data-mode="' + mode + '"]').waitFor();
    await init.close();
    const start = Date.now();
    const queue = [...ids];
    ctx.on("response", (r) => {
        if (r.status() >= 400) problems.push(new URL(r.url()).pathname + " HTTP " + r.status());
    });
    ctx.on("request", (req) => {
        const url = new URL(req.url());
        if (!url.protocol.startsWith("http")) return;
        if (url.origin !== target.origin || req.method() !== "GET") problems.push(req.method() + " " + url.origin + url.pathname);
    });
    console.log("Replaying " + queue.length + " drinks · " + mode + " · " + browser.version());
    async function worker() {
        const p = await ctx.newPage();
        let current: string | undefined;
        p.on("pageerror", (e) => problems.push(current + " " + e.message));
        while ((current = queue.shift())) {
            try {
                const row = await run(p, drinks.get(current)!);
                const seconds = Math.round((Date.now() - start) / 1000);
                console.log(rows.length + "/" + ids.length + " · " + seconds + " s · " + JSON.stringify(row));
            } catch (error) {
                const issue = current + " · " + (error as Error).message.slice(0, 230);
                problems.push(issue);
                console.error(issue);
                if (problems.length >= 10) throw new Error("Aborting after 10 errors");
            }
        }
        await p.close();
    }
    const pages = mobileWebKit ? 1 : all3d ? 2 : full3d ? 1 : 3;
    await Promise.all(Array.from({ length: pages }, worker));
    const report = {
        mode,
        pages,
        reducedMotion: !full3d,
        browser: browser.version(),
        seconds: Math.round((Date.now() - start) / 1000),
        recipes: rows.length,
        rehearsals,
        steps: rows.reduce((sum, row) => sum + row.steps, 0),
        problems,
        results: rows.sort((a, b) => a.catalog_id.localeCompare(b.catalog_id, "en")),
    };
    console.log(report.recipes + " recipes, " + report.steps + " steps, " + report.seconds + " s, " + problems.length + " errors");
    assert.deepEqual(problems, []);
    assert.equal(rows.length, ids.length);
    if (!smoke && process.argv.includes("--report")) {
        mkdirSync(new URL("../test-results/", import.meta.url), { recursive: true });
        writeFileSync(new URL("../test-results/browser-" + (all3d ? "all-3d" : mode) + ".json", import.meta.url), JSON.stringify(report, null, 2) + "\n");
    }
} finally {
    await browser.close();
}
