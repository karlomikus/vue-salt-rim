import { expect, type Page } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";

const here = path.dirname(fileURLToPath(import.meta.url));
const words = JSON.parse(readFileSync(path.join(here, "../src/locales/messages/zh-CN.json"), "utf8"));
export const capture = async (p: Page, slug: string) => {
    if (!process.env.BAR_SCREENSHOTS) return;
    await expect(p.locator(".shelf .preparing:visible")).toHaveCount(0);
    await p.evaluate(async () => {
        await document.fonts.ready;
        const visible = [...document.images].filter((image) => {
            const box = image.getBoundingClientRect();
            return box.top < innerHeight && box.bottom > 0;
        });
        await Promise.allSettled(visible.map((image) => image.decode()));
    });
    await p.screenshot({ path: path.join(process.env.BAR_SCREENSHOTS, slug + ".png"), animations: "disabled" });
};

export async function enter(p: Page, account: { email: string; password: string; user?: string; bar?: string }) {
    await p.goto("/login");
    await expect(p.locator("#email")).toBeVisible({ timeout: 15000 });
    await expect(p.locator("html")).toHaveAttribute("lang", "zh-CN");
    await capture(p, "01-login");
    await p.getByRole("link", { name: /注册/ }).click();
    await p.locator("#password-repeat").waitFor();
    await p.fill("#email", account.email);
    await p.fill("#password", account.password);
    await p.fill("#password-repeat", account.password);
    await p.fill("#name", account.user ?? "青柠");
    const registration = p.waitForResponse((res) => res.url().endsWith("/auth/register") && res.request().method() === "POST");
    await p.locator("button[type=submit]").click();
    expect((await registration).status()).toBeLessThan(300);
    await p.waitForURL("**/login");
    await p.fill("#email", account.email);
    await p.fill("#password", account.password);
    await p.locator("button[type=submit]").click();
    await p.waitForURL("**/bars");
    await p.locator('a[href="/bars/form"]').first().click();
    await expect(p.locator("#bar-default-data")).toHaveValue("cocktails");
    await expect(p.locator("#default-currency")).toHaveValue("CNY");
    await p.fill("#name", account.bar ?? "橙花酒吧");
    const started = Date.now();
    const creation = p.waitForResponse((res) => res.url().endsWith("/api/bars") && res.request().method() === "POST", { timeout: 180000 });
    await p.locator("button[type=submit]").click();
    expect((await creation).status()).toBeLessThan(300);
    await p.waitForURL("**/bars", { timeout: 180000 });
    await p.locator(".bar__actions a").filter({ hasText: "选择酒吧" }).click({ timeout: 90000 });
    await p.waitForURL((url) => url.pathname === "/");
    await expect(p.locator("body")).toContainText("金汤力", { timeout: 30000 });
    await expect(p.locator("body")).toContainText("800");
    console.log("Bar ready with the initial catalog after " + (Date.now() - started) + " ms");
    await capture(p, "02-home");
}

export async function knowledge(p: Page) {
    await p.goto("/cocktails");
    const result = p.locator(".cocktail-grid-item__title").filter({ hasText: /^玛格丽特$/ });
    const search = p.locator('.resource-search__content__filter input[type="search"]');
    const drawer = p.locator("dialog.drawer[open]");
    await expect(p.locator(".cocktail-grid-item").first()).toBeVisible();
    await capture(p, "03-recipes");
    await p.getByRole("button", { name: "筛选器", exact: true }).click();
    for (const [name, key, value] of [
        ["难度", "difficulty", "2"],
        ["基酒", "base", "tequila"],
        ["调酒技法", "technique", "shake"],
    ] as const) {
        const group = drawer.getByRole("button", { name, exact: true });
        if ((await group.getAttribute("aria-expanded")) === "false") await group.click();
        await drawer.locator(`input[id^="${key}-"][value="${value}"] + label`).click();
    }
    await drawer.getByRole("button", { name: "应用筛选", exact: true }).click();
    await expect(p).toHaveURL((url) => url.searchParams.get("filter[difficulty]") === "2");
    for (const text of ["Margarita", "玛格丽特"]) {
        const start = Date.now();
        const request = p.waitForResponse((r) => r.url().includes("/cocktails?") && decodeURIComponent(r.url()).includes(text) && r.ok());
        await search.fill(text);
        await search.press("Enter");
        await request;
        await expect(result.first()).toBeVisible();
        console.log("Combined filter + " + text + " after " + (Date.now() - start) + " ms");
    }
    const margarita = p.locator("a.cocktail-grid-item").filter({ has: result }).first();
    await expect(margarita.locator('a, button, [tabindex], [role="button"]')).toHaveCount(0);
    await expect(margarita).not.toContainText("Margarita");
    await margarita.locator(".cocktail-grid-item__summary").getByText("摇和", { exact: true }).click();
    await expect(p.getByTestId("simulate")).toBeVisible();
    await expect(p.locator(".profile-overview .level").first()).toContainText("进阶");
    const cocktail = new URL(p.url()).pathname;
    await capture(p, "04-margarita");
    await p.locator(".profile-overview a[href^='/ingredients/']").first().click();
    const add = p.locator(".shelf-actions__action").first();
    await expect(add).toContainText("添加到酒吧库存");
    await add.click();
    await expect(add).toContainText("从酒吧库存移除");
    const ingredient = new URL(p.url()).pathname;
    await p.reload();
    await expect(add).toContainText("从酒吧库存移除");
    await expect(p.locator('a[href^="/academy/lab?ingredient"]')).toBeVisible();
    await capture(p, "05-ingredient");
    await p.goto(cocktail);
    await p.locator(".guide-links a[href='/academy/gear/margarita']").click();
    await expect(p.locator("canvas").first()).toBeVisible();
    await expect(p.locator("main")).toContainText("玛格丽特杯");
    await capture(p, "06-glass");
    await p.goto(cocktail);
    await p.locator(".guide-links a[href='/academy/gear/jigger']").click();
    await expect(p.locator("main")).toContainText("量酒器");
    await expect(p.locator("canvas").first()).toBeVisible();
    await capture(p, "07-jigger");
    await gearSearch(p);
    await p.goto("/academy/classic/manhattan");
    await p.locator('.bar-title a[href^="/cocktails/"]').click();
    const gallery = p.locator(".cocktail-details swiper-container");
    await expect(gallery.locator("swiper-slide")).toHaveCount(2);
    const active = gallery.locator(".swiper-slide-active");
    await expect(active).toHaveAttribute("aria-label", "图片 1，共 2 张");
    await gallery.getByRole("button", { name: "下一张图片" }).click();
    await expect(active).toHaveAttribute("aria-label", "图片 2，共 2 张");
    await expect.poll(() => active.locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await gallery.getByRole("button", { name: "查看第 1 张图片" }).click();
    await expect(active).toHaveAttribute("aria-label", "图片 1，共 2 张");
    return { cocktail, ingredient };
}

export async function gearSearch(p: Page) {
    const input = p.locator(".gear-page input[type='search']");
    await input.fill("摇酒壶");
    const links = p.locator(".gear-links a");
    await expect(links).toHaveCount(3);
    const next = p.getByRole("button", { name: "下一件杯具或器具" });
    await next.click();
    await expect(p.locator(".gear-page article h2")).toHaveText("波士顿摇酒壶");
    await p.getByRole("button", { name: "上一件杯具或器具" }).click();
    await expect(p.locator(".gear-page article h2")).toHaveText("法式摇酒壶");
    await input.fill("玛格丽特杯");
    await expect(links).toHaveCount(1);
    await next.click();
    await expect(next).toBeDisabled();
    await expect(p.locator(".gear-page article h2")).toHaveText("玛格丽特杯");
    await expect(links).toHaveAttribute("aria-current", "page");
}

export async function guided(p: Page, cocktail: string) {
    await p.goto(cocktail);
    await p.getByTestId("simulate").click();
    const execute = p.getByTestId("execute-step");
    const again = p.getByRole("button", { name: /上一步/ });
    const scene = p.locator('.bar-scene[data-mode="3d"]');
    await expect(scene).toBeVisible({ timeout: 20000 });
    await expect(execute).toBeEnabled();
    await capture(p, "08-studio");
    const seen: string[] = [];
    let firstMeasure = true;
    const start = Date.now();
    for (let i = 1; i <= 32; i++) {
        await expect(execute).toBeEnabled();
        const step = (await execute.innerText()).split(" ·")[0]!;
        seen.push(step);
        if (step === words.bench.action.ice) await expect(p.locator(".current-step")).toContainText("模拟占位约 108 ml");
        if (step === words.bench.action.measure && firstMeasure) {
            firstMeasure = false;
            const measure = p.locator('[data-vessel="jigger"]');
            await p.getByTestId("demo-step").click();
            await expect(execute).toBeDisabled();
            await expect(execute).toBeEnabled();
            await expect(measure).toContainText("0 ml");
            const hold = p.locator(".guided-actions .hold");
            await hold.scrollIntoViewIfNeeded();
            const rect = (await hold.boundingBox())!;
            await p.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
            await p.mouse.down();
            await expect(measure).toContainText(/[1-9][\d.]* ml/);
            await p.waitForTimeout(450);
            await capture(p, "09-pour");
            await p.mouse.up();
            await again.click();
            await expect(measure).toContainText("0 ml");
        }
        await execute.click();
        if (step === words.bench.action.finish) break;
        await expect(execute).toBeDisabled();
        if (step === words.bench.action.shake || step === words.bench.action.strain) {
            await p.waitForTimeout(450);
            await expect(p.locator(".current-step progress")).toHaveAttribute("value", String(i - 1));
            await expect(p.locator(".inspector h3").last()).toHaveText("本步完成后");
            await capture(p, step === words.bench.action.shake ? "10-shake" : "11-strain");
        }
        await expect(execute).toBeEnabled();
    }
    for (const key of ["measure", "ice", "shake", "strain", "finish"]) expect(seen).toContain(words.bench.action[key]);
    await expect(p.getByTestId("save-mix")).toBeVisible();
    await expect(p.locator('[data-vessel="shaker"]')).toContainText("0 ml");
    await expect(p.locator('[data-vessel="glass"] span')).toHaveText("137.5 ml");
    await expect(p.locator('[data-vessel="shaker"]')).toHaveAttribute("aria-description", /80\.5 ml/);
    await expect(p.locator('[data-vessel="glass"] .ice-mark')).toHaveCount(0);
    await expect(p.locator(".remaining-ice")).toHaveText("摇酒壶 · 方冰 · 模拟占位约 80.5 ml");
    await expect(p.locator(".stock")).toBeHidden();
    await expect(p.locator(".review .recipe-info")).toContainText("60 ml / 60 ml");
    await expect(p.locator(".review .log li")).toHaveCount(13);
    await expect(p.locator(".inspector .metrics")).toContainText("%");
    await p.waitForTimeout(1200);
    await capture(p, "12-finished");
    console.log("Interactive Margarita in " + seen.length + " steps, " + (Date.now() - start) + " ms");
}

export async function course(p: Page) {
    await p.goto("/academy");
    await expect(p.locator(".guide")).toBeVisible();
    await capture(p, "13-academy");
    await p.locator(".track a").nth(4).click();
    await expect(p.locator(".quiz")).toBeVisible();
    await p.locator(".quiz button").nth(1).click();
    await expect(p.locator(".quiz p")).toBeVisible();
    await capture(p, "14-lesson");
    await p.reload();
    await expect(p.locator(".reading nav a").first()).toContainText("✓");
    await p.locator('.school-nav a[href="/academy/technique"]').click();
    await p.locator('.lessons a[href="/academy/technique/shake"]').click();
    const show = p.getByTestId("show-action");
    await expect(show).toBeEnabled();
    await expect(p.locator('.bar-scene[data-mode="3d"]')).toBeVisible();
    await show.click();
    await expect(show).toBeDisabled();
    await p.waitForTimeout(520);
    await capture(p, "15-course-demo");
    await expect(show).toBeEnabled();
    await p.getByTestId("practice-action").click();
    const next = p.getByTestId("execute-step");
    await expect(next).toContainText("摇和");
    await expect(p.locator(".current-step progress")).toHaveAttribute("value", "9");
    // 60 + 22.5 + 22.5 = 105 ml, plus the 2.4% ice melt in the previous step.
    await expect(p.locator('[data-vessel="shaker"] span')).toHaveText("107.52 ml");
    await expect(p.locator('[data-item="shaker"]')).toContainText("107.5 ml", { timeout: 20000 });
    await expect(p.locator(".feedback")).toContainText("已按配方备好前 9 步");
    await next.click();
    await expect(next).toBeEnabled();
    await p.getByRole("button", { name: /上一步/ }).click();
    await expect(next).toContainText("摇和");
    await p.goBack();
    await p.getByRole("link", { name: "查看原配方", exact: true }).first().click();
    await p.getByTestId("simulate").click();
    await expect(p.getByTestId("execute-step")).toBeEnabled();
}

export async function glossary(p: Page) {
    await p.goto("/academy");
    await p.locator(".academy input[type=search]").fill("Jigger");
    await p.locator(".matches a[href*='/academy/glossary']").click();
    const search = p.locator(".academy input[type=search]");
    const entries = p.locator(".dictionary > a");
    await expect(entries.first()).toContainText("双头量酒器");
    await expect(entries.first()).toHaveAttribute("href", "/academy/gear/jigger");
    await search.fill("ABV");
    await expect(entries.first()).toContainText("酒精体积分数");
    await entries.first().click();
    await expect(p.locator(".reading")).toContainText("酒精体积分数与稀释");
    await p.locator('.school-nav a[href="/academy/glossary"]').click();
    await expect(entries).toHaveCount(138);
    await capture(p, "25-glossary");
    await search.fill("调和法");
    await expect(entries.first()).toHaveAttribute("href", "/academy/technique/stir");
    await search.fill("Fruity");
    await expect(entries.first()).toContainText("果香");
    await entries.first().click();
    await expect(p).toHaveURL((url) => url.searchParams.get("filter[flavor]") === "果香");
    await expect(p.locator(".cocktail-grid-item").first()).toBeVisible();
}

async function saveRecipe(p: Page, title: string, note: string) {
    await p.getByTestId("save-mix").click();
    const form = p.locator(".save-mix");
    if (p.url().includes("/academy/studio")) {
        await expect(form.getByTestId("save-photo")).toBeChecked();
        await expect.poll(() => form.locator(".cover img").evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(900);
    }
    await form.locator("#saved-recipe-name").fill(title);
    await form.locator("textarea").last().fill(note);
    await form.locator("button[type=submit]").click();
    await p.waitForURL("**/cocktails/*");
    await expect(p.locator("body")).toContainText(title);
    await expect(p.locator(".note-content").filter({ hasText: note }).first()).toBeVisible();
    return new URL(p.url()).pathname;
}
export const originalName = "金橙午后 · 试调一号";
export const variantName = "玛格丽特 · 黄柠檬版";
export const stepText = "量取前让量酒器保持水平，平视液面。";

export async function dragPour(p: Page) {
    await p.goto("/academy/studio");
    await expect(p.locator('.bar-scene[data-mode="3d"]')).toBeVisible();
    const search = p.locator(".material-list input[type=search]");
    await search.fill("Gin");
    const top = p.locator(".material-options button").first();
    await expect(top).toContainText("金酒");
    await top.click();
    await p.getByTestId("to").selectOption("shaker");
    const cup = (k: string) => p.locator('[data-vessel="' + k + '"] span');
    const ready = () => expect(p.getByTestId("finish")).toBeEnabled();
    const center = async (item: string) => {
        const node = p.locator('[data-item="' + item + '"]');
        await expect(node).toBeVisible();
        const b = (await node.boundingBox())!;
        return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    const drag = async (from: string, to: string) => {
        const a = await center(from),
            b = await center(to);
        await p.mouse.move(a.x, a.y);
        await p.mouse.down();
        await p.mouse.move(b.x, b.y - 90, { steps: 6 });
    };
    await drag("bottle", "jigger");
    const volume = async () => parseFloat(await cup("jigger").innerText());
    await expect.poll(volume, { intervals: [50] }).toBeGreaterThan(4);
    const during = await volume();
    await expect.poll(volume, { intervals: [60] }).toBeGreaterThan(during);
    await p.mouse.up();
    await ready();
    const measured = await cup("jigger").innerText();
    await expect(p.getByTestId("from")).toHaveValue("jigger");
    await expect(p.getByTestId("to")).toHaveValue("shaker");
    await drag("jigger", "shaker");
    await p.mouse.up();
    await ready();
    await expect(cup("jigger")).toHaveText("0 ml");
    await expect(cup("shaker")).toHaveText(measured);
    await drag("ice", "shaker");
    await p.mouse.up();
    await ready();
    const inspector = p.locator(".inspector");
    await expect(inspector).toContainText(/冰占位 [1-9]/);
    await expect(inspector).toContainText("操作记录 · 3");
    await p.getByRole("button", { name: /撤销/ }).click();
    await expect(inspector).toContainText("冰占位 0 ml");
    await expect(cup("shaker")).toHaveText(measured);
    await p.getByRole("button", { name: /重做/ }).click();
    await expect(inspector).toContainText(/冰占位 [1-9]/);
    await p.getByRole("button", { name: "重新开始", exact: true }).click();
    await p.locator(".dialog-confirm").getByRole("button", { name: "确认" }).click();
    await expect(cup("shaker")).toHaveText("0 ml");
    await expect(p.getByRole("button", { name: /撤销/ })).toBeDisabled();
}

export async function original(p: Page) {
    await p.goto("/academy/studio");
    await expect(p.getByTestId("dose")).toBeVisible();
    const controls = p.locator(".manual-actions");
    const button = (name: string) => controls.getByRole("button", { name, exact: true });
    const ready = () => expect(p.getByTestId("finish")).toBeEnabled();
    await p.getByTestId("to").selectOption("shaker");
    for (const [en, localized, amount] of [
        ["Gin", "金酒", "35"],
        ["Orange juice", "橙汁", "45"],
        ["Lime juice", "青柠汁", "10"],
    ] as const) {
        await p.locator(".material-list input[type=search]").fill(en!);
        await p
            .locator(".material-options button")
            .filter({ has: p.getByText(localized, { exact: true }) })
            .first()
            .click();
        await p.getByTestId("dose").fill(amount!);
        await p.getByTestId("measure").click();
        await ready();
        await expect(p.locator('[data-vessel="jigger"]')).toContainText(amount + " ml");
        await p.getByTestId("transfer").click();
        await ready();
    }
    await expect(p.locator('[data-vessel="shaker"]')).toContainText("90 ml");
    await button("冰与装饰").click();
    await button("加冰").click();
    await ready();
    await button("调制").click();
    await button("摇和").click();
    await button("执行此步").click();
    await ready();
    await p.getByTestId("from").selectOption("shaker");
    await p.getByTestId("to").selectOption("glass");
    await p.getByTestId("doubleStrain").click();
    await ready();
    await button("冰与装饰").click();
    await controls.getByRole("combobox", { name: "装饰", exact: true }).selectOption("orange");
    await button("装饰").click();
    await ready();
    await p.getByTestId("finish").click();
    await expect(p.locator(".mix-stats .flavor").first()).toBeVisible();
    await expect(p.locator(".mix-stats .metrics")).toContainText("%");
    await expect(p.locator(".inspector")).toContainText("青柠汁");
    await p.waitForTimeout(1250);
    await expect(p.locator(".review .log")).toContainText("双重过滤");
    await capture(p, "16-original");
    const drink = await saveRecipe(p, originalName, "试调记录 · 对照柑橘比例");
    await expect(p.locator(".cocktail-ingredients__ingredient")).toHaveCount(3);
    await expect(p.locator(".cocktail-ingredients__ingredient").first()).toContainText("35 ml");
    await verifyPhoto(p);
    await capture(p, "17-saved");
    await p.getByTestId("edit-knowledge").click();
    await p.getByTestId("level-select").selectOption("2");
    await p.locator('[data-field="aliases"]').fill("午后试调");
    await p.getByTestId("edit-steps").check();
    const editor = p.locator(".knowledge-edit");
    await editor.locator("details summary").first().click();
    await editor.locator("details textarea").first().fill(stepText);
    const ice = editor.locator("details").filter({ has: p.locator("summary").filter({ hasText: "加冰" }) });
    await ice.locator("summary").click();
    const shape = ice.getByRole("combobox", { name: "练习冰型" });
    const estimate = ice.getByRole("spinbutton", { name: /模拟用冰/ });
    await expect(shape).toHaveValue("cube");
    await expect(estimate).toHaveValue("27");
    await shape.selectOption("block");
    await expect(estimate).toHaveValue("65");
    await estimate.fill("64.5");
    await ice.locator("textarea").fill("放一块大方冰到摇酒壶。");
    await editor.locator("button[type=submit]").click();
    await expect(p.getByTestId("edit-knowledge")).toBeVisible();
    await expect(p.locator(".recipe-steps")).toContainText(stepText);
    await p.reload();
    await expect(p.locator(".profile-overview")).toContainText("午后试调");
    await expect(p.locator(".profile-overview .level").first()).toHaveText("进阶");
    return drink;
}
export async function variant(p: Page, cocktail: string) {
    await p.goto(cocktail);
    await p.locator('.profile-overview a.control[href^="/academy/lab?"]').click();
    const stats = p.locator(".mix-stats .metrics");
    await expect(stats).toContainText("24%");
    await capture(p, "18-lab");
    const amount = p.locator(".ingredient-row .amount").first();
    await expect(amount).toHaveValue("60");
    await amount.fill("45");
    await expect(stats).toContainText("22.74%");
    await p.getByTestId("substitute").nth(2).click();
    await p.locator(".material-list input[type=search]").fill("Lemon Juice");
    await p
        .locator(".material-options button")
        .filter({ has: p.getByText("柠檬汁", { exact: true }) })
        .first()
        .click();
    const delta = p.locator(".duet");
    await expect(delta).toContainText("青柠汁");
    await expect(delta).toContainText("柠檬汁");
    await expect(delta.locator(".changed").first()).toBeVisible();
    await expect(delta.locator("thead")).toContainText("替换前");
    const abv = delta.locator("tr").filter({ hasText: "酒精" }).filter({ hasText: "%" });
    await expect(abv.locator("td")).toHaveText(["22.74", "22.74", "0"]);
    await p.getByRole("button", { name: "参考配方", exact: true }).click();
    await expect(delta.locator("thead")).toContainText("A · 玛格丽特");
    await expect(abv.locator("td")).toHaveText(["24", "22.74", "-1.26"]);
    await p.getByTestId("comparison").evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }));
    await capture(p, "19-comparison");
    await p.locator("label.water input").fill("18");
    await expect(stats).toContainText("17.1 ml");
    const id = await saveRecipe(p, variantName, "试调记录 · 减少基酒并换用黄柠檬");
    await expect(p.locator("a[href='" + cocktail + "']").first()).toBeVisible();
    await expect(p.locator(".cocktail-ingredients__ingredient").first()).toContainText("45 ml");
    await expect(p.getByTestId("practice-estimate")).toContainText("17.1 ml");
    await capture(p, "20-variant");
    return id;
}

async function verifyPhoto(p: Page) {
    const image = p.locator(".cocktail-details__column-image swiper-slide img").first();
    await expect(image).toHaveAttribute("alt", words.lab.studioCredit);
    await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
}

export async function persisted(p: Page, paths: { cocktail: string; ingredient: string; original: string; variant: string }) {
    await p.goto(paths.ingredient);
    await expect(p.locator(".shelf-actions__action").first()).toContainText("从酒吧库存移除");
    await p.goto(paths.cocktail);
    await expect(p.locator("body")).toContainText("玛格丽特");
    await expect(p.locator(".cocktail-ingredients__ingredient").first()).toContainText("60 ml");
    await p.goto(paths.original);
    await verifyPhoto(p);
    await expect(p.locator(".profile-overview")).toContainText("午后试调");
    await expect(p.locator(".recipe-steps")).toContainText(stepText);
    await p
        .locator(".recipe-steps")
        .getByRole("button", { name: /展开全部/ })
        .click();
    await expect(p.locator(".recipe-steps")).toContainText("大方冰 · 模拟占位约 64.5 ml");
    await expect(p.locator(".note-content").first()).toContainText("试调记录");
    await p.goto(paths.variant);
    await expect(p.locator("body")).toContainText(variantName);
    await expect(p.locator(".cocktail-ingredients__ingredient").first()).toContainText("45 ml");
    await p.locator('.profile-overview a.control[href^="/academy/lab?"]').click();
    await expect(p.locator("label.water input")).toHaveValue("18");
    await expect(p.locator(".mix-stats .metrics")).toContainText("112.1 ml");
    await p.goto("/cocktails");
    const search = p.locator('.resource-search__content__filter input[type="search"]');
    await search.fill("午后试调");
    await search.press("Enter");
    await expect(p.locator(".cocktail-grid-item__title").first()).toHaveText(originalName);
    await expect(p.locator(".cocktail-grid-item")).toHaveCount(1);
}

export async function challenge(p: Page, cocktail: string) {
    await p.goto(cocktail);
    await p.getByTestId("simulate").click();
    await expect(p.getByTestId("execute-step")).toBeEnabled();
    const title = p.locator(".studio-page .bar-title");
    const scene = p.locator('.bar-scene[data-mode="3d"] canvas');
    await expect(p.locator(".bar-scene__marker").first()).toBeVisible();
    const firstCanvas = await scene.elementHandle();
    await title.getByRole("button", { name: "独立制作" }).click();
    await expect(p.getByTestId("dose")).toBeVisible();
    await expect(p.getByTestId("next-step")).toHaveCount(0);
    await expect(p.locator(".recipe-info")).toHaveCount(0);
    await p.getByRole("button", { name: "显示原配方" }).click();
    await expect(p.locator(".recipe-info")).toBeVisible();
    await p.getByRole("button", { name: "隐藏原配方" }).click();
    const picker = title.locator(".recipe-select input");
    await picker.focus();
    await picker.fill("Whiskey Sour");
    await expect(title.locator(".recipe-choices button").first()).toContainText("威士忌酸");
    await picker.press("Enter");
    await expect(p.locator(".inspector")).toContainText("威士忌酸");
    expect(await scene.evaluate((canvas, first) => canvas === first, firstCanvas)).toBe(true);
    await firstCanvas!.dispose();
    await p.getByTestId("dose").fill("15");
    await p.getByTestId("pour").click();
    await expect(p.getByTestId("finish")).toBeEnabled();
    await p.getByRole("button", { name: "显示原配方" }).click();
    await expect(p.locator(".recipe-info")).toContainText("15 ml");
    await p.getByTestId("finish").click();
    await expect(p.getByTestId("save-mix")).toBeVisible();
}

export async function devices(p: Page, cocktail: string) {
    const fits = async () => expect(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const profile = async (language: string, theme: string) => {
        await p.goto("/settings/profile");
        await expect(p.locator("#name")).not.toHaveValue("");
        await p.locator("#ui-language").selectOption(language);
        await p.locator("#ui-theme").selectOption(theme);
        await p.locator("form.settings-page__content button[type=submit]").click();
        await expect(p.locator("html")).toHaveAttribute("lang", language);
        await expect(p.locator("body")).toHaveAttribute("data-theme", theme);
    };
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(cocktail);
    await p.getByTestId("simulate").click();
    await expect(p.locator('#guide-dock [data-testid="next-step"]')).toBeInViewport();
    await expect(p.getByTestId("execute-step")).toBeInViewport();
    await expect(p.locator(".bar-scene")).toBeVisible();
    await fits();
    await p.waitForTimeout(650);
    await capture(p, "21-phone");
    await p.locator(".sound-tools select").selectOption("simple");
    await expect(p.locator('.bar-scene[data-mode="simple"]')).toBeVisible();
    await p.getByTestId("execute-step").click();
    await expect(p.getByTestId("execute-step")).toBeEnabled();
    await expect(p.locator(".current-step")).toContainText("第 2 步");
    await p.setViewportSize({ width: 1220, height: 768 });
    await expect(p.locator('.inspector [data-testid="next-step"]')).toHaveCount(1);
    await expect(p.getByTestId("execute-step")).toBeInViewport();
    await p.locator(".sound-tools select").selectOption("auto");
    await p.goto(cocktail);
    await p.locator('.profile-overview a.control[href^="/academy/lab?"]').click();
    await p.setViewportSize({ width: 320, height: 780 });
    await p.locator(".ingredient-row .amount").first().fill("45");
    await expect(p.locator(".live-readout")).toContainText("22.74%");
    await fits();
    expect(await p.locator(".duet").evaluate((el) => el.scrollWidth <= el.parentElement!.clientWidth + 1)).toBe(true);
    await p.setViewportSize({ width: 390, height: 844 });
    await p.locator(".duet").evaluate((el) => el.scrollIntoView({ block: "start" }));
    await p.waitForTimeout(350);
    await capture(p, "22-mobile-comparison");
    await p.setViewportSize({ width: 900, height: 1024 });
    await profile("zh-CN", "light");
    await p.goto("/academy/chapter/flavor");
    await expect(p.locator(".school-page .library a[href^='/cocktails/']").first()).toBeVisible();
    await expect(p.locator("body")).toHaveAttribute("data-theme", "light");
    await fits();
    await capture(p, "23-reading");
    await p.setViewportSize({ width: 1440, height: 940 });
    await profile("en-US", "dark");
    await p.goto(cocktail);
    await expect(p.locator("html")).toHaveAttribute("lang", "en-US");
    await expect(p.locator("body")).toHaveAttribute("data-theme", "dark");
    await expect(p.getByTestId("simulate")).toBeVisible();
    await expect(p.locator("body")).toContainText("Margarita");
    await expect(p.locator(".profile-overview .level").first()).toContainText("Intermediate");
    await capture(p, "24-english");
    await profile("zh-CN", "classic");
    await p.reload();
    await expect(p.locator("html")).toHaveAttribute("lang", "zh-CN");
    await expect(p.locator("body")).toHaveAttribute("data-theme", "classic");
    await p.setViewportSize({ width: 1500, height: 960 });
}

export async function exchange(p: Page, cocktail: string) {
    await p.goto(cocktail);
    await p.locator('.profile-overview a.control[href^="/academy/lab?"]').click();
    await expect(p.locator(".ingredient-row")).toHaveCount(4);
    await p.locator(".ingredient-row .amount").first().fill("45");
    await p.locator("label.water input").fill("20");
    await expect(p.locator(".mix-stats .metrics")).toContainText("114 ml");
    await p.getByRole("button", { name: words.lab.pour, exact: true }).click();
    await expect(p.locator('[data-vessel="glass"]')).toContainText("114 ml");
    await p.getByTestId("finish").click();
    await expect(p.locator(".mix-stats .metrics")).toContainText("114 ml");
    await p.getByRole("button", { name: words.bench.transferLab, exact: true }).click();
    await expect(p.locator("label.water input")).toHaveValue("20");
    await expect(p.locator(".mix-stats .metrics")).toContainText("114 ml");
    await p.getByTestId("save-mix").click();
    await p.locator("#saved-recipe-name").fill("临时试配");
    await p.locator(".ingredient-row .amount").first().fill("42");
    await expect(p.locator("#saved-recipe-name")).toHaveValue("临时试配");
    await expect(p.locator(".save-mix")).toContainText("110.4 ml");
}
