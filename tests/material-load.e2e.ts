// Use an isolated local Compose test project. This creates one disposable bar and its own materials.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium, expect } from "@playwright/test";
import { enter } from "./journeys.ts";

const target = new URL(process.env.BAR_TEST_URL || "http://localhost:18090");
assert(target.protocol === "http:" && ["localhost", "127.0.0.1"].includes(target.hostname) && target.port);
const browser = await chromium.launch({ channel: process.env.BAR_BROWSER });
const page = await browser.newPage({ baseURL: target.origin, locale: "zh-CN", viewport: { width: 1360, height: 940 }, serviceWorkers: "block" });
const errors: string[] = [];
type Entry = { id: number; name: string };
page.on("pageerror", (e) => errors.push(e.name));
page.on("response", (r) => {
    const u = new URL(r.url());
    if (u.protocol.startsWith("http") && (u.origin !== target.origin || r.status() >= 400)) errors.push(u.pathname + " HTTP " + r.status());
});
try {
    const request = page.waitForRequest((r) => new URL(r.url()).pathname === "/bar/api/cocktails" && !!r.headers()["bar-assistant-bar-id"], { timeout: 180000 });
    const [first] = await Promise.all([request, enter(page, { email: randomUUID() + "@example.invalid", password: randomUUID() + "Ba!" })]);
    // The two headers belong to the freshly created account, never to a host profile.
    const headers = {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: (await first.headerValue("authorization"))!,
        "Bar-Assistant-Bar-Id": (await first.headerValue("bar-assistant-bar-id"))!,
    };
    const url = new URL("/bar/api/ingredients", target.origin);
    const count = 1003;
    const sample = "跨页原料样本";
    const started = Date.now();
    for (let n = 1; n <= count - 322; n++) {
        const result = await fetch(url, {
            method: "POST",
            headers,
            redirect: "error",
            body: JSON.stringify({ name: sample + String(n).padStart(4, "0"), units: "ml", strength: 25 }),
            signal: AbortSignal.timeout(30000),
        });
        assert.equal(result.status, 201, "ingredient " + n);
        await result.body?.cancel();
    }
    console.log("Created 681 materials via HTTP in", Date.now() - started, "ms");
    const pending: Promise<Entry[]>[] = [];
    page.on("response", (r) => {
        const u = new URL(r.url());
        if (u.pathname === url.pathname && u.searchParams.get("per_page") === "500") pending.push(r.json().then((body) => body.data));
    });
    const list = page.locator(".material-list");
    const results = list.locator("[data-material]");
    const search = list.locator("input[type=search]");
    async function loaded(start: number) {
        await expect(list.locator("option").first()).toContainText("1003", { timeout: 60000 });
        const duration = Date.now() - start;
        const pages = await Promise.all(pending.splice(0));
        assert.deepEqual(
            pages.map((p) => p.length),
            [500, 500, 3],
        );
        const items = pages.flat();
        assert.equal(new Set(items.map((i) => i.id)).size, count);
        await expect(results).toHaveCount(40);
        await list.locator(".material-options button").last().click();
        await expect(results).toHaveCount(80);
        await search.fill(items.at(-1)!.name);
        await expect(results.first()).toHaveAttribute("data-material", String(items.at(-1)!.id));
        console.log(new URL(page.url()).pathname, "first 40 visible after", duration, "ms; last page searchable");
        return items;
    }
    let start = Date.now();
    await page.goto("/academy/lab");
    const materials = await loaded(start);
    const last = materials.filter((item) => item.name.startsWith(sample)).at(-1)!;
    assert(materials.indexOf(last) >= 500);
    await search.fill(last.name);
    await expect(results).toHaveCount(1);
    await results.click();
    await page.locator(".ingredient-row .amount").fill("50");
    await page.locator("label.water input").fill("0");
    await expect(page.locator(".mix-stats .metrics")).toContainText("50 ml");
    await expect(page.locator(".mix-stats .metrics")).toContainText("25%");
    await expect(page.locator(".mix-stats .metrics")).toContainText("12.5 ml");
    start = Date.now();
    await page.getByRole("button", { name: "调整后去操作台", exact: true }).click();
    await expect(page.locator('[data-vessel="glass"]')).toContainText("50 ml", { timeout: 60000 });
    const fromStudio = await loaded(start);
    assert.deepEqual(
        fromStudio.map((r) => r.id),
        materials.map((r) => r.id),
    );
    await expect(page.locator(".inspector")).toContainText(last.name);
    await search.fill("Gin");
    await expect(results.first()).toContainText("金酒");
    await page.getByTestId("finish").click();
    await expect(page.locator(".mix-stats .metrics")).toContainText("25%");
    await expect(page.locator(".mix-stats .metrics")).toContainText("12.5 ml");
    assert.deepEqual(errors, []);
    console.log("1,003 unique IDs per view, 50 ml at 25%, 12.5 ml ethanol, no errors");
} finally {
    await browser.close();
}
