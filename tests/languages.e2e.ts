// Exercise a real profile and the same bar throughout all language switches.
import { chromium, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { enter } from "./journeys.ts";

const base = new URL(process.env.BAR_TEST_URL ?? "http://127.0.0.1:18083");
assert(base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname) && base.port);
const bundle = (group: string, code: string) => JSON.parse(readFileSync(new URL(group + "/" + code + ".json", import.meta.url), "utf8"));
const locales = Object.keys(bundle("../src/locales/messages", "en-US").locales).filter((v) => v !== "help");
const browser = await chromium.launch({ channel: process.env.BAR_BROWSER, args: ["--enable-unsafe-swiftshader"] });
const p = await browser.newPage({ baseURL: base.origin, locale: "zh-CN", viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
const problems: string[] = [];
p.on("pageerror", (e) => problems.push(e.message));
p.on("response", (r) => {
    if (r.status() >= 400) problems.push(new URL(r.url()).pathname + " " + r.status());
});

async function check(code: string, area: string) {
    await expect(p.locator("html")).toHaveAttribute("lang", code);
    const body = await p.locator("body").innerText();
    if (code !== "zh-CN") {
        const unexpected = body.split("\n").filter((line) => /\p{Script=Han}/u.test(line));
        if (unexpected.length) problems.push([code, area, ...unexpected.slice(0, 3)].join(" ").slice(0, 185));
    }
    if (/(?:learn|school|bench|scene|lab|welcome)\.[a-zA-Z]/.test(body)) problems.push(code + " " + area + " unresolved key");
    if (await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)) problems.push(code + " " + area + " overflow");
}

try {
    await p.goto("/login");
    const language = p.locator(".auth-brand select");
    await expect(language.locator("option")).toHaveCount(locales.length);
    for (const code of [...locales, "zh-CN"]) {
        await language.selectOption(code);
        await expect(language).toBeEnabled();
        await check(code, "login");
    }
    await enter(p, { email: randomUUID() + "@example.invalid", password: randomUUID() + "Ba!", user: "Rin", bar: "Bar 42" });
    const nav = p.locator(".subnavigation-bar");
    await expect(nav.locator('a[href="/academy"]')).toHaveCount(1);
    await expect(nav.locator('a[href^="/academy/"]')).toHaveCount(0);
    await p.goto("/cocktails");
    const input = p.locator('.resource-search__content__filter input[type="search"]');
    await input.fill("Margarita");
    await input.press("Enter");
    const card = p
        .locator("a.cocktail-grid-item")
        .filter({ has: p.locator("h2", { hasText: /^玛格丽特$/ }) })
        .first();
    await expect(card).toBeVisible();
    const href = await card.getAttribute("href");
    assert(href);
    await expect(card).not.toContainText("Margarita");
    await expect(card.locator("a,button,[role=button],[tabindex]")).toHaveCount(0);
    for (const child of [".cocktail-grid-item__summary span:first-child", ".cocktail-grid-item__summary span:last-child", ".chip", "img", "h2"]) {
        await card.locator(child).first().click();
        await expect(p.getByTestId("simulate")).toBeVisible();
        expect(new URL(p.url()).pathname).toBe(href);
        await p.goBack();
        await card.waitFor();
    }

    for (const code of [...locales.filter((l) => l !== "zh-CN"), "zh-CN"]) {
        const copy = bundle("../src/locales/messages", code);
        await p.goto("/settings/profile");
        await expect(p.locator("#name")).toHaveValue("Rin");
        await p.locator("#ui-language").selectOption(code);
        await p.locator("form.settings-page__content button[type=submit]").click();
        await expect(p.locator("html")).toHaveAttribute("lang", code);
        await expect(nav.locator('a[href="/academy"]')).toHaveText(copy.learn.academy);
        await p.reload();
        await expect(p.locator("#ui-language")).toHaveValue(code);
        await check(code, "profile");
        await p.goto(href);
        await expect(p.getByTestId("simulate")).toBeVisible();
        await expect(p.locator(".profile-overview .level").first()).toHaveText(copy.learn.d2);
        await p.locator(".profile-overview details summary").first().click();
        if (code === "zh-CN") await expect(p.locator("main")).not.toContainText(/\b(?:Margarita|Triple Sec)\b/);
        if (code !== "zh-CN") {
            const menu = bundle("../resources/data/knowledge/translations", code);
            const recipe = menu.cocktails.margarita;
            const ingredient = code === "en-US" ? menu.ingredients["tequila-blanco"].name : bundle("../resources/data/knowledge/vocabulary", code).ingredients["tequila-blanco"];
            await expect(p.locator("main").last()).toContainText(ingredient);
            await expect(p.locator("main").last()).toContainText(recipe.description.slice(0, 48));
            await expect(p.locator("main").last()).toContainText(recipe.instructions.split("\n")[0].replace(/^1\.\s*/, ""));
            await expect(p.locator("main").last()).toContainText(recipe.garnish);
        }
        await check(code, "recipe");
        await p.locator(".profile-overview a[href^='/ingredients/']").first().click();
        await expect(p.locator(".ingredient-info")).toBeVisible();
        if (code !== "zh-CN") {
            const tequila = bundle("../resources/data/knowledge/translations", code).ingredients["tequila-blanco"];
            await expect(p.locator(".has-markdown").first()).toContainText(tequila.description.slice(0, 48));
        }
        await check(code, "ingredient");

        await nav.locator('a[href="/academy"]').click();
        const sections = p.locator(".school-nav");
        await expect(sections).toHaveCount(1);
        await expect(sections.locator("a")).toHaveCount(8);
        await expect(p.locator(".track nav a")).toHaveCount(9);
        await check(code, "academy");
        await p.locator(".track nav a").first().click();
        await expect(p.locator(".quiz")).toBeVisible();
        if (code !== "zh-CN") {
            const unit = bundle("../src/locales/academy", code).chapters.start.lessons[0];
            await expect(p.locator(".reading article .prose")).toHaveText(unit.text);
            await expect(p.locator(".quiz button")).toHaveText(unit.options);
        }
        await check(code, "lesson");
        await sections.locator('[href="/academy/technique"]').click();
        await p.locator('.lessons [href="/academy/technique/shake"]').click();
        await expect(p.getByTestId("show-action")).toBeVisible();
        if (code !== "zh-CN") await expect(p.locator(".bar-title h1")).toHaveText(bundle("../src/locales/academy", code).techniques.shake.name);
        await check(code, "shake");
        await sections.locator('[href="/academy/classic"]').click();
        const fields = p.locator(".recipe-filters");
        const difficulty = fields.locator('[data-field="difficulty"]');
        const level = difficulty.locator("select");
        await expect(fields.locator("option:checked")).toHaveText(
            [copy.learn.difficulty, copy.learn.bases, copy.learn.techniques, copy.learn.flavors, copy.learn.tools].map((label) => label + " · " + copy.learn.all),
        );
        await level.selectOption("1");
        await expect(level.locator("option:checked")).toHaveText(copy.learn.d1);
        await expect(difficulty.getByRole("button")).toHaveAccessibleName(copy.catalogBrowse.clear.replace("{item}", copy.learn.difficulty));
        await expect(p.locator(".classic-grid a").first()).toBeVisible();
        await check(code, "filtered classics");
        await difficulty.getByRole("button").click();
        await expect(level).toHaveValue("");
        await expect(p.locator(".classic-grid a")).toHaveCount(29);
        await check(code, "unfiltered classics");
        await sections.locator('[href="/academy/glossary"]').click();
        await expect(p.locator(".dictionary > a")).toHaveCount(138);
        await check(code, "glossary");
        await sections.locator('[href="/academy/gear"]').click();
        await expect(p.locator(".gear-page article h2")).toBeVisible();
        await check(code, "glass");
        await sections.locator('[href="/academy/studio"]').click();
        await expect(p.getByTestId("dose")).toBeVisible();
        await check(code, "studio");
        await sections.locator('[href="/academy/lab"]').click();
        await expect(p.locator(".material-options button").first()).toBeVisible();
        await check(code, "lab");
        await p.setViewportSize({ width: 390, height: 844 });
        await expect(sections.locator("select")).toBeVisible();
        await sections.locator("select").selectOption("/academy");
        await expect(p.locator(".track nav a").first()).toBeVisible();
        await check(code, "mobile academy");
        await p.setViewportSize({ width: 1440, height: 900 });
        console.log(code, "checked", problems.length, "issues so far");
    }
    await p.setViewportSize({ width: 390, height: 844 });
    await p.locator(".bottom-nav button[aria-expanded]").last().click();
    await expect(p.locator('.more-nav a[href="/academy"]')).toHaveCount(1);
    await expect(p.locator('.more-nav a[href^="/academy/"]')).toHaveCount(0);
    expect(problems).toEqual([]);
} catch (error) {
    console.error(new URL(p.url()).pathname, problems.slice(0, 10));
    throw error;
} finally {
    await browser.close();
}
