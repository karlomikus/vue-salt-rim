// Exercise the real course, demonstration and equipment routes in one isolated bar.
// Run from frontend with Node 24 after the catalog and verify-sim checks.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, expect as check } from "@playwright/test";
import { enter } from "./journeys.ts";
import chapters from "../src/academy/chapters.json" with { type: "json" };
import classics from "../src/academy/classics.json" with { type: "json" };
import techniques from "../resources/data/knowledge/techniques.json" with { type: "json" };
import equipment from "../resources/data/knowledge/gear.json" with { type: "json" };
import recipes from "../resources/data/knowledge/cocktails.json" with { type: "json" };
import ingredients from "../resources/data/knowledge/ingredients.json" with { type: "json" };
import { readFileSync } from "node:fs";
const coverage: { demonstrations: Record<string, string[]> } = JSON.parse(
    readFileSync(new URL("../test-results/simulation-coverage.json", import.meta.url), "utf8"),
);

const target = new URL(process.env.BAR_TEST_URL || "http://localhost:18087");
assert(["127.0.0.1", "localhost"].includes(target.hostname) && target.port && target.protocol === "http:");
const expect = check.configure({ timeout: 20000 });
const browser = await chromium.launch({ channel: process.env.BAR_BROWSER, args: ["--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ baseURL: target.origin, locale: "zh-CN", viewport: { width: 1440, height: 960 }, serviceWorkers: "block" });
const start = Date.now();
const problems: string[] = [];
const counts = { lessons: 0, ingredients: 0, references: 0, demos: 0, techniques: 0, classics: 0, gear: 0, terms: 0 };
const recipeName = (id: string) => recipes[id as keyof typeof recipes].name;
const res = (width: number) => page.setViewportSize({ width, height: width < 700 ? 844 : 960 });
const fit = async (label: string) => {
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    assert(extra <= 1, label + " horizontal overflow " + extra);
};
page.on("pageerror", (e) => problems.push(e.message));
page.on("response", (r) => {
    const u = new URL(r.url());
    if (u.protocol.startsWith("http") && (r.status() >= 400 || u.origin !== target.origin)) problems.push(r.status() + " " + u.pathname);
});
let shelves = 0;
page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.pathname === "/bar/api/cocktails" && u.searchParams.has("filter[catalog_id]")) shelves++;
});
async function reading() {
    await res(390);
    await page.goto("/academy");
    const track = page.locator(".track progress");
    await expect(track).toHaveAttribute("value", "0");
    await page.locator(".featured .cta").click();
    const quiz = page.locator(".quiz");
    for (const chapter of chapters) {
        for (const lesson of chapter.lessons) {
            await expect(page.locator(".reading h1")).toHaveText(lesson.title);
            const current = page.locator('.reading nav a[aria-current="page"]');
            await expect(current).toHaveCount(1);
            await expect(current).toContainText(lesson.title);
            await expect(page.locator(".reading .ingredient b")).toContainText(ingredients[lesson.term as keyof typeof ingredients].name);
            counts.ingredients++;
            const drinks = page.locator(".reading .practice");
            await expect(drinks.locator("a b")).toHaveText(lesson.examples.map((id) => recipeName(id) + " ↗"));
            for (const drink of await drinks.all()) {
                const ids = await drink
                    .locator('a[href^="/academy/studio?"], a[href^="/academy/lab?"]')
                    .evaluateAll((a) => a.map((n) => new URL((n as HTMLAnchorElement).href).searchParams.get("recipe")));
                assert(ids[0] && ids.length === 2 && ids[0] === ids[1], lesson.title + " has different recipe links");
                counts.references++;
            }
            await expect(quiz.locator("button")).toHaveText(lesson.options);
            await quiz
                .locator("button")
                .nth((lesson.answer + 1) % lesson.options.length)
                .click();
            await expect(quiz.locator(".warn")).toBeVisible();
            await expect(current).not.toContainText("✓");
            await quiz.locator("button").nth(lesson.answer).click();
            await expect(quiz.locator(".correct")).toBeVisible();
            await expect(current).toContainText("✓");
            counts.lessons++;
            await fit(lesson.title);
            await page.locator(".reading article .spread > .cta").last().click();
        }
        console.log("read", chapter.id, counts.lessons);
    }
    await expect(page.locator(".lessons a")).toHaveCount(Object.keys(techniques).length);
    await page.locator('.school-nav a[href="/academy"]').first().click();
    await page.reload();
    await expect(track).toHaveAttribute("value", String(counts.lessons));
    await expect(track).toHaveAttribute("max", String(counts.lessons));
    await page.locator('.school-nav a[href="/academy/glossary"]').click();
    const terms = page.locator(".dictionary > a");
    await expect(terms).toHaveCount(138);
    counts.terms = await terms.count();
    await fit("glossary");
}
async function demoLessons() {
    await page.locator('.school-nav a[href="/academy/technique"]').click();
    const show = page.getByTestId("show-action");
    const selection = page.locator(".demo select");
    const links = page.locator(".demo .spread > a");
    for (const [key, skill] of Object.entries(techniques)) {
        await res(counts.techniques % 2 ? 390 : 1440);
        const before = shelves;
        if (counts.techniques === 0) await page.locator('.lessons a[href="/academy/technique/measure"]').click();
        else await page.locator(".bar-title select").selectOption(key);
        await expect(page.locator(".bar-title h1")).toContainText(skill.name);
        await expect(page.locator(".technique ol li")).toHaveText(skill.steps);
        await expect(page.locator(".technique article a.tag")).toHaveCount(skill.tools.length);
        const expected = coverage.demonstrations[key]!;
        for (const [idx, id] of skill.examples.entries()) {
            if (skill.examples.length > 1) {
                const pick = page.locator('.examples button[data-catalog="' + id + '"]');
                if (idx) await pick.click();
                await expect(pick).toHaveAttribute("aria-pressed", "true");
            }
            await expect(links).toContainText(recipeName(id));
            await expect(show).toBeEnabled();
            await expect(page.locator('.demo .bar-scene[data-mode="3d"] canvas').first()).toBeVisible();
            const record = expected[idx]!;
            assert(record.startsWith(id + " · "));
            const [from, to] = record.split(" · ")[1]!.split("–").map(Number);
            await expect(selection).toHaveValue(String(from! - 1));
            await show.click();
            await expect(show).toHaveText("重播");
            await expect(show).toBeEnabled({ timeout: 50000 });
            await expect(selection).toHaveValue(String(to! - 1));
            const link = new URL((await page.getByTestId("practice-action").getAttribute("href"))!, target);
            const play = new URL((await page.locator(".technique a.cta").getAttribute("href"))!, target);
            assert.equal(link.searchParams.get("recipe"), play.searchParams.get("recipe"));
            assert.equal(link.searchParams.get("step"), String(to));
            assert.equal(await links.getAttribute("href"), await page.locator(".technique a.control").getAttribute("href"));
            await fit(key + " " + id);
            counts.demos++;
        }
        assert.equal(shelves - before, 1, key + " should load only once");
        counts.techniques++;
        console.log("demo", key, counts.demos);
    }
}

async function classicLessons() {
    const index = page.locator('.school-nav a[href="/academy/classic"]');
    for (const [id, lesson] of Object.entries(classics)) {
        await res(counts.classics % 2 ? 390 : 1440);
        await index.click();
        await expect(page.locator(".classic-grid a")).toHaveCount(Object.keys(classics).length);
        await page.locator('.classic-grid a[href="/academy/classic/' + id + '"]').click();
        await expect(page.locator(".lesson h2")).toHaveText(lesson.title);
        await expect(page.locator(".lesson .callout p")).toHaveText(lesson.experiment);
        await expect(page.getByTestId("show-action")).toBeEnabled();
        await expect(page.locator(".lesson .kit a").first()).toBeVisible();
        const dose = page.locator(".lesson .quantity");
        assert((await dose.count()) > 0);
        await expect(page.locator(".lesson .diagram span")).toHaveCount(await dose.count());
        const lab = new URL((await page.locator('.lesson a[href^="/academy/lab?"]').getAttribute("href"))!, target);
        const studio = new URL((await page.locator('.bar-title a[href^="/academy/studio?"]').getAttribute("href"))!, target);
        assert.equal(lab.searchParams.get("recipe"), studio.searchParams.get("recipe"));
        await fit("classic " + id);
        counts.classics++;
        if (id === "whiskey-sour") {
            await page.locator('.lesson a[href*="/technique/shake?"]').click();
            const chosen = page.locator(".examples button[aria-pressed=true]");
            await expect(chosen).toHaveAttribute("data-catalog", id);
            await page.locator('.examples button[data-catalog="margarita"]').click();
            await expect(chosen).toHaveAttribute("data-catalog", "margarita");
            await page.reload();
            await expect(chosen).toHaveAttribute("data-catalog", "margarita");
            await page.getByTestId("practice-action").click();
            await expect(page.getByTestId("execute-step")).toContainText("摇和");
            await expect(page.locator(".current-step progress")).toHaveAttribute("value", "10");
            await page.goBack();
            await page.locator(".technique a.control").click();
            await page.locator('.guide-links a[href*="/technique/shake?"]').click();
            await expect(chosen).toHaveAttribute("data-catalog", "margarita");
        }
        console.log("classic", id);
    }
    for (const [id, skill] of [
        ["eggnog", "foam"],
        ["100-year-old-cigar", "prep"],
    ]) {
        await page.goto("/academy/technique/" + skill + "?from=" + id);
        const reference = page.getByTestId("reference-steps");
        await expect(reference).toContainText(recipes[id as keyof typeof recipes].instructions);
        await page.locator(".examples button").first().click();
        await expect(page.getByTestId("show-action")).toBeEnabled();
        await expect(reference).toHaveCount(0);
    }
}
async function exhibits() {
    await page.locator('.school-nav a[href="/academy/gear"]').click();
    for (const entry of [...Object.values(equipment.glasses), ...Object.values(equipment.utensils)]) {
        await res(counts.gear % 2 ? 390 : 1440);
        const label = entry.name;
        const link = page.locator('.gear-links a[href="/academy/gear/' + entry.model + '"]');
        if (counts.gear === Object.keys(equipment.glasses).length) await page.locator(".selector .segment button").last().click();
        await link.click();
        await expect(link).toHaveAttribute("aria-current", "page");
        await expect(page.locator(".gear-page article h2")).toHaveText(label);
        const host = page.locator(".exhibit__canvas");
        await expect(host.locator("canvas")).toBeVisible();
        await host.press("ArrowRight");
        await page.locator(".exhibit__actions button").last().click();
        await page.locator(".exhibit__actions button").nth(1).click();
        await expect(page.locator(".gear-page .shelf a").first()).toBeVisible();
        const studio = page.locator(".gear-page article a.cta");
        const url = new URL((await studio.getAttribute("href"))!, target);
        assert.equal(url.searchParams.get("capacity" in entry ? "glass" : "tool"), entry.model);
        await fit("gear " + entry.model);
        if (process.argv.includes("--report")) {
            // Capture the real, reset model at the same scale after testing both layouts.
            await res(1440);
            await host.scrollIntoViewIfNeeded();
            await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
            await host.screenshot({
                path: fileURLToPath(new URL("../test-results/screenshots/gear/" + entry.model + ".jpg", import.meta.url)),
                type: "jpeg",
                quality: 92,
                style: ".exhibit__hint, .exhibit__actions { visibility: hidden; }",
            });
        }
        counts.gear++;
        console.log("gear", entry.model);
    }
}
try {
    await enter(page, { email: "learning-" + randomUUID() + "@example.test", password: randomUUID() + "a9T!" });
    await reading();
    await demoLessons();
    await classicLessons();
    await exhibits();
    assert.deepEqual(problems, []);
    const report = { browser: browser.version(), seconds: Math.round((Date.now() - start) / 1000), ...counts, problems };
    console.log(report);
    if (process.argv.includes("--report")) {
        const output = new URL("../test-results/", import.meta.url);
        mkdirSync(output, { recursive: true });
        writeFileSync(new URL("academy-browser.json", output), JSON.stringify(report, null, 2) + "\n");
    }
} finally {
    await browser.close();
}
