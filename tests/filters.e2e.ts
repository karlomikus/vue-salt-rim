// Exercise the drawer in a disposable local bar with the complete catalog.
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";
import { capture, enter } from "./journeys.ts";

const target = new URL(process.env.BAR_TEST_URL || "http://localhost:18090");
assert(target.protocol === "http:" && ["localhost", "127.0.0.1"].includes(target.hostname) && target.port);
const browser = await chromium.launch({ channel: process.env.BAR_BROWSER });
const page = await browser.newPage({ baseURL: target.origin, locale: "zh-CN", viewport: { width: 1440, height: 960 }, serviceWorkers: "block" });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.name + " " + e.message.slice(0, 160)));
page.on("response", (r) => {
    const u = new URL(r.url());
    if (u.protocol.startsWith("http") && (u.origin !== target.origin || r.status() >= 400)) errors.push(u.pathname + " HTTP " + r.status());
});

try {
    await enter(page, { email: randomUUID() + "@example.invalid", password: randomUUID() + "Ba!" });
    const calls: string[] = [];
    page.on("request", (r) => {
        const url = new URL(r.url());
        if (["xhr", "fetch"].includes(r.resourceType()) && url.pathname.startsWith("/bar/api/")) calls.push(url.pathname.slice(9).replace(/bars\/\d+/, "bars/:id"));
    });
    const drawer = page.locator("dialog.drawer[open]");
    const filters = page.getByRole("button", { name: "筛选器", exact: true });
    const open = async (name: string) => {
        const section = drawer.getByRole("button", { name, exact: true });
        if ((await section.getAttribute("aria-expanded")) === "false") await section.click();
    };
    const ingredients = drawer.locator("input[id^=specific-ingredients-]");
    const lime = drawer.locator('label[for^="specific-ingredients-"]').filter({ hasText: /^青柠汁$/i });
    const glass = drawer.locator('label[for^="glass-"]').filter({ hasText: /^玛格丽特杯$/ });
    const intermediate = drawer.locator('label[for^="difficulty-"]').filter({ hasText: /^进阶$/ });
    const apply = drawer.getByRole("button", { name: "应用筛选", exact: true });
    const results = page.locator(".cocktail-grid-item__title");
    const selected = drawer.locator('input[type="checkbox"]:checked');

    await page.goto("/cocktails");
    await expect(results.first()).toBeVisible({ timeout: 15000 });
    assert.deepEqual([...calls].sort(), ["bars/:id", "cocktails"]);
    console.log("Entered catalog with only the bar and cocktail requests");

    await page.route("**/bar/api/glasses*", (route) => route.abort(), { times: 1 });
    await filters.click();
    await open("难度");
    await intermediate.click();
    await expect(selected).toHaveCount(1);
    await drawer.getByRole("button", { name: "重新加载" }).click();
    await open("特定原料");
    await expect(ingredients).toHaveCount(322, { timeout: 15000 });
    await expect(selected).toHaveCount(1);
    await expect(drawer.getByRole("alert")).toHaveCount(0);
    await drawer.getByRole("searchbox", { name: "特定原料" }).fill("Lime juice");
    await lime.click({ timeout: 6000 });
    await open("杯型");
    await glass.click();
    await expect(selected).toHaveCount(3);
    const otherCalls = () => calls.filter((path) => path !== "cocktails");
    const initial = otherCalls();
    assert.equal(initial.filter((path) => path === "glasses").length, 2);
    await apply.click();
    await expect(results.filter({ hasText: /^玛格丽特$/ })).toBeVisible({ timeout: 15000 });
    const path = decodeURIComponent(page.url());
    for (const key of ["difficulty", "specific_ingredients", "glass_id"]) assert(path.includes(key));
    console.log("Retry retained draft. Difficulty, lime juice and glass selected Margarita");

    await page.setViewportSize({ width: 390, height: 844 });
    await filters.click();
    await expect(selected).toHaveCount(3);
    await expect(ingredients).toHaveCount(322);
    await lime.click();
    await expect(selected).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(drawer).toHaveCount(0);
    await expect(page.locator("input[id^=specific-ingredients-]")).toHaveCount(0);
    await filters.click();
    await expect(selected).toHaveCount(3);
    await page.keyboard.press("Escape");
    await page.getByTitle("清除所有筛选", { exact: true }).click();
    await expect(results).toHaveCount(50, { timeout: 15000 });
    await filters.click();
    await expect(selected).toHaveCount(0);
    await open("特定原料");
    await expect(ingredients).toHaveCount(322);
    assert.deepEqual(otherCalls(), initial);
    assert.deepEqual(errors, []);
    console.log("390 px viewport: reopen, discard, clear and reuse 322 materials without another options request");

    await page.keyboard.press("Escape");

    const field = (key: string) => page.locator(`.filter-select[data-field="${key}"]`);
    const select = (key: string) => field(key).getByRole("combobox");
    const clear = async (key: string) => {
        const box = field(key);
        await expect(box).toHaveClass(/is-active/);
        await box.getByRole("button").click();
        await expect(select(key)).toHaveValue("");
        await expect(box).not.toHaveClass(/is-active/);
        await expect(box.getByRole("button")).toHaveCount(0);
    };
    const neutral = async (count: number) => {
        await expect(page.locator(".filter-select select")).toHaveCount(count);
        await expect(page.locator(".filter-select select option:checked")).toHaveText(Array(count).fill(/全部/));
        await expect(page.locator(".filter-select.is-active, .filter-select button")).toHaveCount(0);
    };
    const fits = async () => assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await expect(page.locator(".filter-select")).toHaveCount(0);
    await expect(page.locator(".cocktail-grid-item__summary")).not.toContainText([/分步模拟|辅助模拟|自主练习/]);
    await filters.click();
    await open("模拟方式");
    await drawer.locator('input[id^="simulation-"][value="guided"] + label').click();
    await apply.click();
    await expect(page).toHaveURL(/guided/);
    await page.getByTitle("清除所有筛选", { exact: true }).click();
    await expect(page).not.toHaveURL(/simulation/);
    await fits();

    await page.goto("/settings/profile");
    await page.locator("#ui-theme").selectOption("light");
    await page.locator("form.settings-page__content button[type=submit]").click();
    await expect(page.locator("body")).toHaveAttribute("data-theme", "light");
    const catalog = page.waitForResponse((r) => new URL(r.url()).searchParams.has("filter[catalog_id]"));
    await page.goto("/academy/classic");
    const cards = page.locator(".classic-grid a");
    await expect(cards).toHaveCount(29);
    await neutral(5);
    const { data } = (await (await catalog).json()) as { data: { flavors: string[]; tools: string[] }[] };
    for (const key of ["flavor", "tool"] as const) {
        const available = new Set(data.flatMap((r) => (key === "tool" ? r.tools : r.flavors)));
        const values = await select(key)
            .locator("option")
            .evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
        assert.deepEqual(new Set(values.slice(1)), available);
    }
    await capture(page, "27-classic-all-mobile");
    const background = () => field("base").evaluate((el) => getComputedStyle(el).backgroundColor);
    const paper = await background();
    const count = calls.length;
    const original = await cards.elementHandles();
    const monitor = await page.evaluateHandle(() => {
        const status = { empty: false, loading: false };
        const observer = new MutationObserver(() => {
            status.empty ||= !document.querySelector(".classic-grid a");
            status.loading ||= !!document.querySelector(".library .preparing");
        });
        observer.observe(document.querySelector(".library")!, { childList: true, subtree: true });
        return { observer, status };
    });
    await select("base").dispatchEvent("pointerdown", { pointerType: "mouse" });
    await select("base").focus();
    await select("base").selectOption("gin");
    await expect(cards).toHaveCount(7);
    const status = await monitor.evaluate(({ observer, status }) => {
        observer.disconnect();
        return status;
    });
    assert.deepEqual(status, { empty: false, loading: false });
    assert.equal(await page.evaluate((links) => links.filter((link) => link.isConnected).length, original), 7);
    assert.equal(calls.length, count);
    await expect(select("base")).toHaveCSS("box-shadow", "none");
    await expect(select("base")).toHaveCSS("outline-style", "none");
    await expect(field("base")).toHaveCSS("border-color", "rgba(0, 0, 0, 0)");
    await clear("base");
    await expect(cards).toHaveCount(29);
    console.log("Gin kept all seven matching cards, without a blank frame, loading state or API call");
    await select("difficulty").selectOption("2");
    await select("base").selectOption("tequila");
    await select("technique").selectOption("shake");
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toHaveAttribute("href", "/academy/classic/margarita");
    assert.notEqual(await background(), paper);
    await page.mouse.move(0, 0);
    await capture(page, "28-classic-mobile");
    await fits();
    await clear("base");
    assert.equal(await background(), paper);
    await expect(select("difficulty")).toHaveValue("2");
    await expect(select("technique")).toHaveValue("shake");
    await expect(cards.nth(1)).toBeVisible();
    await select("difficulty").selectOption("");
    await clear("technique");
    await expect(cards).toHaveCount(29);
    await neutral(5);
    await page.setViewportSize({ width: 1440, height: 960 });
    await capture(page, "29-classic-all");
    await select("technique").selectOption("measure");
    await field("technique").getByRole("button").focus();
    await page.keyboard.press("Enter");
    await expect(select("technique")).toBeFocused();
    await expect(select("technique")).not.toHaveCSS("box-shadow", "none");
    await neutral(5);

    await page.goto("/academy/topic");
    await neutral(5);
    const shelf = page.locator(".library");
    const visibleRows = shelf.locator(".shelf > a");
    await expect(visibleRows).toHaveCount(8);
    let resume!: () => void;
    const blocked = new Promise<void>((resolve) => (resume = resolve));
    await page.route("**/bar/api/cocktails?*", async (route) => {
        await blocked;
        await route.continue();
    }, { times: 1 });
    await select("base").selectOption("gin");
    await expect(shelf).toHaveAttribute("aria-busy", "true");
    await expect(visibleRows).toHaveCount(8);
    await expect(shelf.locator(".preparing")).toHaveCount(0);
    resume();
    await expect(shelf).toHaveAttribute("aria-busy", "false");
    await select("technique").selectOption("stir");
    await expect(page.locator('.callout a[href="/academy/technique/stir"]')).toBeVisible();
    await clear("technique");
    await expect(page.locator('.callout a[href^="/academy/chapter/spirits"]')).toBeVisible();
    await select("flavor").selectOption("苦味");
    await select("tool").selectOption({ index: 1 });
    const more = page.locator('.bar-title a[href^="/cocktails"]');
    const link = new URL((await more.getAttribute("href"))!, target.origin);
    for (const key of ["base", "tool", "flavor"]) assert.equal(link.searchParams.get(`filter[${key}]`), await select(key).inputValue());
    await clear("tool");
    await expect(shelf).toHaveAttribute("aria-busy", "false");
    await capture(page, "30-topic-filter");
    await more.click();
    await expect(results.first()).toBeVisible();
    await expect(page.locator(".filter-select")).toHaveCount(0);
    await filters.click();
    await open("基酒");
    await open("风味");
    await expect(drawer.locator('input[id^="base-"][value="gin"]')).toBeChecked();
    await expect(drawer.locator('input[id^="flavor-"][value="苦味"]')).toBeChecked();
    await page.keyboard.press("Escape");
    await page.getByTitle("清除所有筛选", { exact: true }).click();
    await expect(results).toHaveCount(50);

    await page.goto("/academy/glossary");
    await neutral(1);
    await select("group").selectOption("tools");
    await expect(page.locator(".dictionary a").first()).toHaveAttribute("href", /gear/);
    await clear("group");
    await page.goto("/ingredients");
    await expect(page.locator(".filter-select")).toHaveCount(0);
    await filters.click();
    await drawer.locator('label[for^="ingredient-category-"]').first().click();
    await apply.click();
    await expect(page).toHaveURL(/descendants_of/);
    await page.getByTitle("清除所有筛选", { exact: true }).click();
    await expect(page).not.toHaveURL(/descendants_of/);
    await page.goto("/academy/lab");
    await neutral(1);
    await select("category").selectOption({ index: 1 });
    await clear("category");
    await fits();

    await page.goto("/settings/profile");
    await page.locator("#ui-language").selectOption("en-US");
    await page.locator("form.settings-page__content button[type=submit]").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
    await page.goto("/academy/classic");
    await expect(cards).toHaveCount(29);
    await select("base").dispatchEvent("pointerdown", { pointerType: "mouse" });
    await select("base").focus();
    await select("base").selectOption("gin");
    await expect(cards).toHaveCount(7);
    await expect(select("base").locator("option:checked")).toHaveText("Gin");
    await expect(select("base")).toHaveCSS("box-shadow", "none");
    await expect(select("base")).toHaveCSS("outline-style", "none");
    await capture(page, "31-gin");
    await page.goto("/cocktails");
    await expect(results).toHaveCount(50);
    await expect(page.locator(".filter-select")).toHaveCount(0);
    await expect(page.locator(".cocktail-grid-item").filter({ hasText: /\b(Guided|Assisted)\b/i })).toHaveCount(0);
    let releaseOptions!: () => void;
    const pendingOptions = new Promise<void>((resolve) => (releaseOptions = resolve));
    await page.route("**/bar/api/glasses*", async (route) => {
        await pendingOptions;
        await route.continue();
    }, { times: 1 });
    await page.getByRole("button", { name: "Filters", exact: true }).click();
    const refinements = drawer.locator(".resource-search__refinements__body");
    await expect(refinements).toHaveAttribute("aria-busy", "true");
    const position = () => drawer.locator("select").first().evaluate((el) => el.getBoundingClientRect().top);
    const start = await position();
    releaseOptions();
    await expect(refinements).toHaveAttribute("aria-busy", "false");
    assert.equal(await position(), start);
    await expect(drawer.getByRole("button", { name: "Apply filters" })).toBeEnabled();
    await capture(page, "32-drawer");
    assert.deepEqual(errors, []);
    console.log("All by default, combined filters, individual clear, focus, URL and mobile layout passed");
} finally {
    await browser.close();
}
