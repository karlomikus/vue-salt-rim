import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

const barName = "南湾练习吧" + Date.now();
const gin = "杜松金酒";
const lime = "鲜青柠汁";
const drink = "海风青柠";
const category = "门店购入";
const note = "青柠酸香清楚，下一杯减少 2 毫升。";
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const link = (page: Page, name: string) => page.getByRole("link", { name, exact: true });

async function submit(page: Page, method: string, endpoint: RegExp, status: number, click: () => Promise<void>) {
    const response = page.waitForResponse((r) => r.request().method() === method && endpoint.test(new URL(r.url()).pathname));
    await click();
    const result = await response;
    expect(result.status(), method + " " + endpoint.source).toBe(status);
    return result;
}

async function account(page: Page, displayName: string, checkFailure = false) {
    const email = randomUUID() + "@example.invalid";
    const password = randomUUID() + "aA!";
    await page.goto("/login");
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await page.getByRole("link", { name: /注册/ }).click();
    await page.locator("#password-repeat").waitFor();
    await page.fill("#email", email);
    await page.fill("#password", password);
    await page.fill("#password-repeat", password);
    await page.fill("#name", displayName);
    const enter = () => page.locator("button[type=submit]").click();
    await submit(page, "POST", /\/auth\/register$/, 201, enter);
    await page.waitForURL("**/login");
    await page.getByRole("link", { name: /注册/ }).waitFor();
    await page.fill("#email", email);
    if (checkFailure) {
        await page.fill("#password", randomUUID());
        await submit(page, "POST", /\/auth\/login$/, 400, enter);
        await expect(page.getByRole("alert").filter({ hasText: /邮箱和密码/ })).toBeVisible();
    }
    await page.fill("#password", password);
    await submit(page, "POST", /\/auth\/login$/, 200, enter);
    await page.waitForURL("**/bars");
    await expect(page.getByText(/还没有加入酒吧/)).toBeVisible();
    return async () => {
        await page.fill("#email", email);
        await page.fill("#password", password);
        await submit(page, "POST", /\/auth\/login$/, 200, enter);
    };
}

async function selectBar(page: Page) {
    await link(page, "选择酒吧").click();
    await page.waitForURL("**/");
    await expect(page.getByRole("banner")).toContainText(barName);
}

async function addIngredient(page: Page, name: string, strength: string, descriptor: string, price: string) {
    await page.goto("/ingredients");
    await link(page, "添加原料").click();
    await page.fill("#name", name);
    const save = () => button(page, "保存").click();
    if (name === gin) {
        await page.fill("#strength", "130");
        const response = await submit(page, "POST", /\/api\/ingredients$/, 422, save);
        expect(response.request().headers()["accept-language"]).toBe("zh-CN");
        await expect(page.getByText(/酒精度.*0 到 100/).first()).toBeVisible();
        await expect(page.getByLabel(/酿酒厂/)).toHaveId("distillery");
        await expect(page.getByLabel(/甜度/)).toHaveId("sweetness");
        await expect(page.getByLabel(/酸度/)).toHaveId("acidity");
        await expect(page.locator("#calculator")).toContainText("基础糖浆");
    }
    await page.fill("#strength", strength);
    if (name === lime) {
        await page.fill("#sweetness", "0");
        await page.fill("#acidity", "0.65");
    }
    await page.fill("#default-units", "ml");
    await page.fill("#origin", "中国");
    await page.fill("#color", name === gin ? "#ffdd88" : "#eeddaa");
    await button(page, descriptor).click();
    await button(page, /添加价格/).click();
    await page.locator("#ingredient-price-category-0").selectOption({ label: category });
    await page.fill("#ingredient-price-price-0", price);
    await page.fill("#ingredient-price-vol-0", "500");
    await page.fill("#ingredient-price-units-0", "ml");
    await submit(page, "POST", /\/api\/ingredients$/, 201, save);
    await expect(page.getByRole("heading", { level: 2 }).first()).toContainText(name);
    await expect(page.locator("main")).toContainText("CN¥" + price + ".00");
    await expect(page.locator("main")).toContainText("原料概览");
    return new URL(page.url()).pathname;
}

async function addRecipe(page: Page) {
    await page.goto("/cocktails");
    await link(page, "添加鸡尾酒").click();
    await page.fill("#name", drink);
    await page.fill("#instructions", "在加冰的杯中倒入金酒和鲜青柠汁，用吧勺搅匀。");
    await page.fill("#garnish", "青柠片");
    for (const [name, amount] of [
        [gin, "45"],
        [lime, "15"],
    ]) {
        await button(page, "添加原料").click();
        await button(page, new RegExp(name)).click();
        await page.getByRole("textbox", { name: /数量:•/ }).fill(amount);
        await button(page, "保存").last().click();
        await page.getByRole("searchbox", { name: /搜索原料/ }).waitFor({ state: "hidden" });
    }
    await button(page, "直调 10%").click();
    await page.locator("#utensil").selectOption({ label: "吧勺" });
    await button(page, /选择杯型/).click();
    await page.getByRole("heading", { name: "古典杯", exact: true }).click();
    await submit(page, "POST", /\/api\/cocktails$/, 201, () => button(page, "保存").click());
    await expect(page.getByRole("heading", { level: 2 }).first()).toContainText(drink);
    for (const text of ["27.27%", "45 ml", "15 ml", "66 ml", "CN¥10.50", "已在购物清单中", "你缺少此原料", "分步制作"]) {
        await expect(page.locator("main")).toContainText(text);
    }
    return new URL(page.url()).pathname;
}

async function language(page: Page, next: "en-US" | "zh-CN") {
    await page.goto("/settings/profile");
    await expect(page.locator("#name")).toHaveValue("初学者");
    await page.getByRole("combobox", { name: /界面语言|Language/ }).selectOption(next);
    await submit(page, "POST", /\/api\/profile$/, 204, () => button(page, /^(保存|Save)$/).click());
    await expect(page.locator("html")).toHaveAttribute("lang", next);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", next);
}

async function changeRole(owner: Page, role: "普通成员" | "访客" | "管理员") {
    await owner.goto("/settings/users");
    await link(owner, "练习成员").click();
    await button(owner, new RegExp("^" + role)).click();
    await submit(owner, "PUT", /\/api\/members\/\d+$/, 204, () => button(owner, "保存").click());
    await expect(owner.getByRole("row").filter({ hasText: "练习成员" })).toContainText(role);
}

test("中文新用户从空酒吧录入原料、上架、调价、写评论并协作", async ({ page, browser, baseURL }) => {
    const other = await browser.newContext({ baseURL, locale: "zh-CN", serviceWorkers: "block" });
    const member = await other.newPage();
    const faults: string[] = [];
    const writes: string[] = [];
    for (const current of [page, member]) {
        current.on("pageerror", (error) => faults.push(error.name));
        current.on("response", (response) => {
            if (response.status() >= 500) faults.push("HTTP " + response.status());
        });
        current.on("request", (r) => {
            const path = new URL(r.url()).pathname;
            if (path.startsWith("/bar/api/") && r.method() !== "GET") writes.push(path);
        });
    }
    let first = "";
    let second = "";
    let recipe = "";
    const signInAgain = await test.step("注册、密码错误、中文登录、按默认人民币和毫升建空酒吧", async () => {
        const login = await account(page, "初学者", true);
        await link(page, "创建酒吧").click();
        await expect(page.locator("#bar-default-data")).toHaveValue("cocktails");
        await expect(page.locator("#default-currency")).toHaveValue("CNY");
        await expect(page.locator("#toggle-academy")).toBeChecked();
        await expect(page.locator("#bar-units")).toHaveValue("ml");
        await page.locator("#bar-default-data").selectOption({ label: "从空酒吧开始" });
        await page.fill("#name", barName);
        await expect(page.getByRole("checkbox", { name: "公开酒吧" })).not.toBeChecked();
        await button(page, "保存").click();
        await selectBar(page);
        await page.goto("/settings/price-categories");
        await button(page, "添加价格分类").click();
        await page.fill("#name", category);
        await button(page, "保存").click();
        await expect(page.locator("main")).toContainText(category);
        return login;
    });
    await test.step("真实原料和报价、无效酒精度、库存与购物清单", async () => {
        first = await addIngredient(page, gin, "40", "草本香", "100");
        await page.getByText("添加到酒吧库存").first().click();
        await expect(page.getByText("从酒吧库存移除").first()).toBeVisible();
        second = await addIngredient(page, lime, "0", "酸味", "50");
        await expect(page.locator("main")).toContainText("0.65");
        await expect(page.getByText("原始值，单位请核对来源")).toHaveCount(2);
        await link(page, "添加到购物清单").click();
        await expect(link(page, "从购物清单移除")).toBeVisible();
        const count = () => writes.filter((s) => s.endsWith("/shopping-list/batch-store")).length;
        const before = count();
        await page.goto("/shopping-list");
        const quantity = page.getByRole("spinbutton", { name: /鲜青柠汁的购买数量/ });
        await expect(quantity).toHaveValue("1");
        await expect(button(page, /减少一份/)).toBeDisabled();
        await quantity.fill("0");
        await quantity.blur();
        await expect(quantity).toHaveValue("1");
        await expect(page.getByText(/大于 0 的整数/)).toBeVisible();
        expect(count()).toBe(before);
        await submit(page, "POST", /\/shopping-list\/batch-store$/, 204, () => button(page, /增加一份/).click());
        await page.reload();
        await expect(quantity).toHaveValue("2");
        expect(count()).toBe(before + 1);
    });
    await test.step("原生配方、酒精度、人民币成本、收藏、半星评分和评论", async () => {
        recipe = await addRecipe(page);
        await button(page, "我的收藏").click();
        await expect(button(page, "我的收藏")).toHaveAttribute("aria-pressed", "true");
        await expect(button(page, "评分 0.5 星")).toHaveCount(0);
        const star = button(page, "评分 1 星");
        await star.click({ position: { x: 2, y: 7 } });
        await expect(star).toHaveAttribute("aria-pressed", "true");
        await star.click();
        await expect(star).toHaveAttribute("aria-pressed", "false");
        await button(page, "评分 4.5 星").click();
        await expect(button(page, "评分 4.5 星")).toHaveAttribute("aria-pressed", "true");
        await button(page, "操作").click();
        await link(page, "写评论").click();
        await page.getByRole("textbox", { name: /内容/ }).fill(note);
        await submit(page, "POST", /\/cocktails\/\d+\/reviews$/, 201, () => button(page, "保存").click());
        await page.reload();
        await expect(page.locator("main")).toContainText(note);
        await expect(button(page, "评分 4.5 星")).toHaveAttribute("aria-pressed", "true");
        await expect(button(page, "我的收藏")).toHaveAttribute("aria-pressed", "true");
    });
    await test.step("实验室使用同一价格分类和稀释率，区分换算成本和缺价", async () => {
        await page.locator('.profile-overview a.control[href^="/academy/lab?"]').click();
        const metrics = page.locator(".mix-stats .metrics");
        const cost = page.getByTestId("comparison").locator("tr").filter({ hasText: "原料成本" }).locator("td");
        await expect(metrics).toContainText("CN¥10.50");
        await expect(metrics).toContainText("27.27%");
        const firstDose = page.locator(".ingredient-row").first();
        await expect(firstDose.locator(".amount")).toHaveValue("45");
        await firstDose.locator(".amount").fill("30");
        await expect(metrics).toContainText("CN¥7.50");
        await expect(metrics).toContainText("24.24%");
        await expect(cost).toHaveText(["10.5", "7.5", "-3"]);
        await firstDose.locator("select").first().selectOption("oz");
        await expect(firstDose.locator(".amount")).toHaveValue("1");
        await expect(metrics).toContainText("CN¥7.50");
        await firstDose.locator("select").first().selectOption("whole");
        await expect(cost).toHaveText(["10.5", "1.5", "—"]);
        await page.goto(recipe);
        await expect(page.locator("main")).toContainText("CN¥10.50");
        await expect(page.locator(".cocktail-ingredients__ingredient").first()).toContainText("45 ml");
    });
    await test.step("删除已购物品并补货，重新打开配方确认不再缺料", async () => {
        await page.goto("/shopping-list");
        await link(page, "从购物清单移除").click();
        await expect(page.getByText("购物清单为空")).toBeVisible();
        await expect(page.getByRole("spinbutton")).toHaveCount(0);
        await page.reload();
        await expect(page.getByText("购物清单为空")).toBeVisible();
        await page.goto(second);
        await page.getByText("添加到酒吧库存").first().click();
        await expect(page.getByText("从酒吧库存移除").first()).toBeVisible();
        await page.goto(recipe);
        await expect(page.locator("main")).toContainText("66 ml");
        await expect(page.locator("main")).not.toContainText("你缺少此原料");
        await expect(page.locator("main")).not.toContainText("已在购物清单中");
        await page.goto(first);
        await page.getByText("从酒吧库存移除").first().click();
        await expect(page.getByText("添加到酒吧库存").first()).toBeVisible();
        await page.reload();
        await page.getByText("添加到酒吧库存").first().click();
        await expect(page.getByText("从酒吧库存移除").first()).toBeVisible();
    });
    await test.step("保存私有酒单分类和定价，验证内置计算器翻译及输入响应", async () => {
        await page.goto("/menu");
        await button(page, "添加酒单分类").click();
        const title = page.getByRole("textbox", { name: /分类标题/ });
        await expect(title).toHaveValue("酒单分类 1");
        await title.fill("夏夜特调");
        await link(page, "添加鸡尾酒").click();
        await button(page, new RegExp(drink)).click();
        const price = page.getByRole("textbox", { name: "价格:", exact: true });
        await price.fill("28");
        await expect(page.getByRole("checkbox", { name: "启用酒吧酒单" })).not.toBeChecked();
        await submit(page, "POST", /\/api\/menu$/, 204, () => button(page, "保存").click());
        await page.reload();
        await expect(title).toHaveValue("夏夜特调");
        await expect(price).toHaveValue("28");
        await expect(page.locator(".menu-item-type")).toHaveText("鸡尾酒");
        await page.goto("/calculators");
        await expect(page.getByRole("article")).toHaveCount(10);
        await page.getByPlaceholder("输入搜索词…").fill("基础糖浆");
        const item = page.getByRole("article");
        await expect(item).toHaveCount(1);
        await item.getByRole("textbox").fill("200");
        await expect(item).toContainText("300.00 克");
        await item.getByRole("textbox").fill("无效");
        await expect(item).toContainText("输入有效数值后查看结果");
    });

    await test.step("按语言显示相同表单错误和删除确认，取消后保留数据", async () => {
        await language(page, "en-US");
        await page.goto("/ingredients/form");
        await page.fill("#name", "Temporary");
        await page.fill("#strength", "-1");
        const response = await submit(page, "POST", /\/api\/ingredients$/, 422, () => button(page, "Save").click());
        expect(response.request().headers()["accept-language"]).toBe("en-US");
        await expect(page.getByText(/strength field must be between 0 and 100/)).toBeVisible();
        await page.goto(recipe);
        await button(page, "Actions").click();
        await link(page, "Remove").click();
        await expect(page.getByText(/permanently delete.*海风青柠/)).toBeVisible();
        await button(page, "Cancel").click();
        await language(page, "zh-CN");
        await page.goto(recipe);
        await button(page, "操作").click();
        await link(page, "移除").click();
        await expect(page.getByText(/永久删除.*海风青柠/)).toBeVisible();
        await button(page, "取消").click();
        await page.reload();
        await expect(page.locator("main")).toContainText(note);
    });
    await test.step("邀请码纠错和访客访问限制，访客仍可浏览知识及独立收藏", async () => {
        await page.goto("/bars");
        const invite = (await page.locator(".bar__invite_code").innerText()).trim();
        await account(member, "练习成员");
        await button(member, "加入酒吧").click();
        await member.fill("#bar-invite-code", "错误的邀请码");
        const join = () => member.locator("button[type=submit]").click();
        await submit(member, "POST", /\/bars\/join$/, 404, join);
        await expect(member.getByText(/请检查邀请码/)).toBeVisible();
        await expect(member.locator("#bar-invite-code")).toBeVisible();
        await member.fill("#bar-invite-code", invite);
        await submit(member, "POST", /\/bars\/join$/, 204, join);
        await selectBar(member);
        await member.goto(recipe);
        await expect(member.locator("main")).toContainText(note);
        await expect(button(member, "我的收藏")).not.toHaveAttribute("aria-pressed", "true");
        await button(member, "操作").click();
        await expect(link(member, "加入酒单")).toHaveCount(0);
        await expect(link(member, "编辑")).toHaveCount(0);
        await member.goto(first);
        await expect(member.getByText("从酒吧库存移除")).toHaveCount(0);
        await expect(link(member, "添加到购物清单")).toBeVisible();
        await member.goto("/calculators");
        await expect(member.getByRole("heading", { name: "基础糖浆" })).toBeVisible();
        await expect(link(member, "编辑")).toHaveCount(0);
        for (const path of ["/menu", "/cocktails/form", "/ingredients/form", "/settings/users", "/calculators/form"]) {
            await member.goto(path);
            await member.waitForURL((url) => url.pathname === "/");
            await expect(member.getByRole("banner")).toContainText(barName);
        }
        for (const path of ["/academy", "/academy/lab", "/academy/studio"]) {
            await member.goto(path);
            await expect(member.locator("main")).not.toBeEmpty();
            await expect(member).toHaveURL(new RegExp(path + "(?:\\?.*)?$"));
        }
    });
    await test.step("学院开关沿用当前酒吧编辑权限，成员不能手动打开设置或已关闭的课程", async () => {
        const form = '.settings-nav a[href^="/bars/form?id="]';
        const academy = '.subnavigation-bar a[href="/academy"]';
        await page.goto("/settings/profile");
        const edit = await page.locator(form).getAttribute("href");
        await member.goto("/settings/profile");
        await expect(member.locator(form)).toHaveCount(0);
        await member.goto(edit!);
        await member.waitForURL("**/bars");
        await expect(member.locator("#toggle-academy")).toHaveCount(0);
        await member.goto("/");
        await expect(member.locator(academy)).toBeVisible();
        await expect(member.locator('.opening a[href="/academy"]')).toBeVisible();
        await page.locator(form).click();
        await page.locator("#toggle-academy").uncheck();
        await submit(page, "PUT", /\/api\/bars\/\d+$/, 204, () => button(page, "保存").click());
        await page.waitForURL("**/bars");
        await expect(page.locator(academy)).toHaveCount(0);
        await member.locator(academy).click();
        await member.waitForURL((url) => url.pathname === "/");
        await expect(member.locator(academy)).toHaveCount(0);
        await expect(member.locator('.opening a[href="/academy"]')).toHaveCount(0);
        await member.goto("/academy/studio");
        await member.waitForURL((url) => url.pathname === "/");
        await changeRole(page, "管理员");
        await member.goto("/settings/profile");
        await member.locator(form).click();
        await expect(member.locator("#toggle-academy")).not.toBeChecked();
        await member.locator("#toggle-academy").check();
        await submit(member, "PUT", /\/api\/bars\/\d+$/, 204, () => button(member, "保存").click());
        await member.waitForURL("**/bars");
        await expect(member.locator(academy)).toBeVisible();
        await page.reload();
        await expect(page.locator(academy)).toBeVisible();
        await changeRole(page, "访客");
    });
    await test.step("访客升级为普通成员，刷新即可录入，降级后不得编辑或管理", async () => {
        await member.goto("/ingredients");
        const items = member.locator(".ingredient-grid-item__title");
        await expect(items).toHaveCount(2);
        await expect(items.filter({ hasText: gin })).toBeVisible();
        await expect(items.filter({ hasText: lime })).toBeVisible();
        await expect(link(member, "添加原料")).toHaveCount(0);
        await changeRole(page, "普通成员");
        await member.goto("/settings/profile");
        await expect(member.locator('.settings-nav a[href^="/bars/form?id="]')).toHaveCount(0);
        await member.goto("/ingredients");
        await link(member, "添加原料").click();
        await member.fill("#name", "薄荷叶");
        await member.fill("#strength", "0");
        await member.fill("#default-units", "leaves");
        await submit(member, "POST", /\/api\/ingredients$/, 201, () => button(member, "保存").click());
        await expect(member.getByRole("heading", { level: 2 }).first()).toContainText("薄荷叶");
        await button(member, "操作").click();
        await expect(link(member, "编辑")).toBeVisible();
        await expect(link(member, "加入酒单")).toHaveCount(0);
        await member.goto("/menu");
        await member.waitForURL((url) => url.pathname === "/");
        await member.goto("/cocktails");
        await expect(link(member, "添加鸡尾酒")).toBeVisible();
        await changeRole(page, "访客");
        await member.reload();
        await expect(member.locator("main")).toContainText(drink);
        await expect(link(member, "添加鸡尾酒")).toHaveCount(0);
        await member.goto("/ingredients/form");
        await member.waitForURL((url) => url.pathname === "/");
        await page.goto("/ingredients");
        await expect(page.locator("main")).toContainText("薄荷叶");
    });
    await test.step("手机宽度下读取和移除成员，复查已撤销的酒吧权限和仍可用的账号", async () => {
        await page.setViewportSize({ width: 390, height: 844 });
        for (const path of ["/menu", "/ingredients/form", "/calculators", recipe, "/settings/users"]) {
            await page.goto(path);
            await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
            await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
        }
        await expect(page.getByText("酒吧所有者")).toBeVisible();
        await expect(link(page, "初学者")).toHaveCount(0);
        await link(page, "从酒吧移除").click();
        await expect(page.getByText(/从本酒吧移除.*练习成员.*个人账号仍会保留/)).toBeVisible();
        await button(page, "取消").click();
        await link(page, "从酒吧移除").click();
        await submit(page, "DELETE", /\/members\/\d+$/, 204, () => button(page, "确认").click());
        await expect(link(page, "练习成员")).toHaveCount(0);
        await member.goto(recipe);
        await member.waitForURL("**/bars");
        await expect(member.getByText(/还没有加入酒吧/)).toBeVisible();
        await member.goto("/settings/profile");
        await expect(member.getByRole("textbox", { name: /显示名称/ })).toHaveValue("练习成员");
    });
    await test.step("退出登录后重新登录，个人记录、配方和成员创建的原料均保留", async () => {
        await page.setViewportSize({ width: 1440, height: 960 });
        await button(page, "个人资料").click();
        await link(page, "退出登录").click();
        await submit(page, "POST", /\/auth\/logout$/, 204, () => button(page, "确认").click());
        await page.waitForURL("**/login");
        await signInAgain();
        await page.waitForURL("**/");
        await page.goto(recipe);
        await expect(page.locator("main")).toContainText(note);
        await expect(button(page, "我的收藏")).toHaveAttribute("aria-pressed", "true");
        await expect(button(page, "评分 4.5 星")).toHaveAttribute("aria-pressed", "true");
        await page.goto("/ingredients");
        await expect(page.locator("main")).toContainText("薄荷叶");
    });
    await other.close();
    expect(writes.filter((path) => path.endsWith("/images"))).toHaveLength(0);
    expect(faults).toEqual([]);
});
