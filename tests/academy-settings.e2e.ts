// Run only against a private Compose test instance. Creates two independent bars.
import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { capture, enter } from "./journeys.ts";

const target = new URL(process.env.BAR_TEST_URL || "http://localhost:18090");
assert(target.protocol === "http:" && ["localhost", "127.0.0.1"].includes(target.hostname) && target.port);
const browser = await chromium.launch({ channel: process.env.BAR_BROWSER });
const page = await browser.newPage({ baseURL: target.origin, locale: "zh-CN", viewport: { width: 1440, height: 960 }, serviceWorkers: "block" });
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
    if (r.status() >= 400) errors.push(new URL(r.url()).pathname + " " + r.status());
});
const menu = page.locator('.subnavigation-bar a[href="/academy"]');
const toggle = page.locator("#toggle-academy");
const save = page.getByRole("button", { name: "保存", exact: true });
const barSettings = page.locator('.settings-nav a[href^="/bars/form?id="]');
const first = "柑橘酒吧";
const second = "青柠酒吧";

async function palette() {
    return page.evaluate(() =>
        ["body", ".site-header", ".subnavigation-bar", ".subnavigation-bar .current-nav"].map((selector) => {
            const css = getComputedStyle(document.querySelector(selector)!);
            return [css.backgroundColor, css.color, css.fontFamily];
        }),
    );
}

async function switchBar(name: string) {
    await page.goto("/bars");
    await page.locator(".bar").filter({ hasText: name }).getByText("选择酒吧", { exact: true }).click();
    await page.waitForURL((url) => url.pathname === "/");
    await expect(page.getByRole("banner")).toContainText(name);
}

async function setAcademy(enabled: boolean) {
    await page.goto("/settings/profile");
    await expect(barSettings).toHaveText("酒吧设置");
    await barSettings.click();
    await expect(toggle).toBeChecked({ checked: !enabled });
    await toggle.setChecked(enabled);
    await save.click();
    await page.waitForURL("**/bars");
    await expect(menu).toHaveCount(Number(enabled));
}

try {
    await enter(page, { email: randomUUID() + "@example.invalid", password: randomUUID() + "Ba!", bar: first });
    await expect(menu).toBeVisible();
    for (const theme of ["light", "dark", "classic"]) {
        await page.goto("/settings/profile");
        await expect(page.locator("#name")).not.toHaveValue("");
        await page.selectOption("#ui-theme", theme);
        await page.selectOption("#ui-language", "en-US");
        await page.locator("form.settings-page__content button[type=submit]").click();
        await expect(page.locator("html")).toHaveAttribute("lang", "en-US");
        await expect(page.locator("body")).toHaveAttribute("data-theme", theme);
        await page.locator('.subnavigation-bar a[href="/cocktails"]').click();
        await expect(page.locator(".cocktail-grid-item").first()).toBeVisible();
        const before = await palette();
        if (theme === "light") {
            await expect(page.locator(".v-toast__item")).toHaveCount(0);
            await capture(page, "33-theme-cocktails");
        }
        await menu.click();
        await expect(page.locator(".featured .cover img")).toBeVisible();
        assert.deepEqual(await palette(), before);
        if (theme === "light") await capture(page, "34-theme-academy");
        await page.locator('.school-nav a[href="/academy/classic"]').click();
        await expect(page.locator(".classic-grid a")).toHaveCount(29);
        assert.deepEqual(await palette(), before);
        console.log(theme, "theme consistent", before.map((colors) => colors[0]));
    }

    await page.goto("/settings/profile");
    await expect(page.locator("#name")).not.toHaveValue("");
    await page.selectOption("#ui-language", "zh-CN");
    await page.selectOption("#ui-theme", "light");
    await page.locator("form.settings-page__content button[type=submit]").click();
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await page.goto("/academy/classic/margarita");
    await page.locator('.bar-title a[href^="/cocktails/"]').click();
    await expect(page.getByTestId("simulate")).toBeVisible();
    const recipe = new URL(page.url()).pathname;
    const ingredient = await page.locator('.profile-overview a[href^="/ingredients/"]').first().getAttribute("href");
    assert(ingredient);
    await page.goto("/bars/form");
    await expect(toggle).toBeChecked();
    await page.fill("#name", second);
    await page.selectOption("#bar-default-data", { label: "从空酒吧开始" });
    await expect(toggle).toBeInViewport();
    await capture(page, "35-academy-create");
    await toggle.uncheck();
    await save.click();
    await page.waitForURL("**/bars");
    await expect(menu).toBeVisible();
    await switchBar(second);
    await expect(menu).toHaveCount(0);
    await expect(page.locator(".opening")).toBeVisible();
    await expect(page.locator('.opening a[href="/academy"]')).toHaveCount(0);
    await switchBar(first);
    await expect(menu).toBeVisible();
    await setAcademy(false);
    await page.goto("/settings/profile");
    await expect(page.locator("#name")).toHaveValue("青柠");
    await expect(page.locator(".overlay-loader")).toHaveCount(0);
    if (process.env.BAR_SCREENSHOTS) {
        await page.locator(".settings-nav").screenshot({ path: process.env.BAR_SCREENSHOTS + "/36-academy-settings.png" });
    }
    await barSettings.click();
    await expect(toggle).not.toBeChecked();
    await expect(toggle).toBeInViewport();
    await capture(page, "37-academy-edit");
    const requested: string[] = [];
    page.on("request", (r) => requested.push(new URL(r.url()).pathname));
    for (const path of ["/academy", "/academy/technique/shake", "/academy/gear/jigger", "/academy/studio", "/academy/lab"]) {
        await page.goto(path);
        await page.waitForURL((url) => url.pathname === "/");
        await expect(page.locator(".opening")).toBeVisible();
        await expect(page.locator('a[href^="/academy"]')).toHaveCount(0);
    }
    assert(!requested.some((p) => /\/(?:AcademyView|StudioView|LabView|GearView|stage)-/.test(p)));
    await page.goto("/cocktails?filter[simulation]=guided");
    await expect(page.locator(".cocktail-grid-item").first()).toBeVisible();
    await page.getByRole("button", { name: "筛选器", exact: true }).click();
    await expect(page.locator("dialog.drawer[open]")).toBeVisible();
    await expect(page.locator("dialog.drawer[open]")).toContainText("难度");
    await expect(page.locator("dialog.drawer[open]")).not.toContainText("模拟方式");
    await page.goto(recipe);
    await expect(page.locator(".guide-links")).toContainText("摇和");
    await expect(page.locator(".guide-links")).toContainText("玛格丽特杯");
    await page.locator(".recipe-steps button[aria-expanded]").click();
    await expect(page.locator('a[href^="/academy"]')).toHaveCount(0);
    await expect(page.getByTestId("simulate")).toHaveCount(0);
    await page.goto(ingredient);
    await expect(page.locator(".ingredient-info")).toBeVisible();
    await expect(page.locator('a[href^="/academy"]')).toHaveCount(0);
    await page.goto("/settings/about");
    await expect(page.locator(".settings-page__content")).toBeVisible();
    await expect(page.locator('a[href^="/academy"]')).toHaveCount(0);
    await page.setViewportSize({ width: 320, height: 760 });
    await page.locator(".bottom-nav button").click();
    await expect(page.locator(".more-nav")).toBeVisible();
    await expect(page.locator('.more-nav a[href="/academy"]')).toHaveCount(0);
    await setAcademy(true);
    await page.locator(".bottom-nav button").click();
    await expect(page.locator('.more-nav a[href="/academy"]')).toBeVisible();
    await page.locator('.more-nav a[href="/academy"]').click();
    await expect(page.locator(".school-nav select")).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.goto(recipe);
    await expect(page.getByTestId("simulate")).toBeVisible();
    await switchBar(second);
    await expect(menu).toHaveCount(0);
    await page.goto("/bars");
    await page.locator(".bar").filter({ hasText: first }).getByText("编辑", { exact: true }).click();
    await expect(toggle).toBeChecked();
    await save.click();
    await page.waitForURL("**/bars");
    await expect(page.getByRole("banner")).toContainText(second);
    await expect(menu).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("banner")).toContainText(second);
    assert.deepEqual(errors, []);
    console.log("Create, edit, reload, deep links, inactive bar edit, desktop and mobile OK");
} finally {
    await browser.close();
}
