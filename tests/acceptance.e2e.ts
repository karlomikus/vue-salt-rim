import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { verifyCatalogSearch } from "./catalog-search";
import { phonePractice } from "./phone.e2e";
import { enter, knowledge, guided, course, glossary, challenge, dragPour, original, variant, persisted, devices, exchange } from "./journeys";

test("中文知识库、调酒教学、自由调制、变体与持久化", async ({ page, baseURL }) => {
    const failures: string[] = [];
    const external = new Set<string>();
    const origin = new URL(baseURL!);
    page.on("pageerror", (error) => failures.push(error.message));
    page.on("response", (r) => {
        const url = new URL(r.url());
        if (r.status() >= 400) failures.push(url.pathname + " " + r.status());
    });
    page.on("request", (r) => {
        const u = new URL(r.url());
        if (u.protocol.startsWith("http") && u.origin !== origin.origin) external.add(u.origin);
    });
    await test.step("注册、登录与默认数据导入", () =>
        enter(page, {
            email: "bar-" + randomUUID() + "@example.test",
            password: randomUUID() + "aA!",
        }));
    const links = await test.step("A · 双语搜索、组合筛选、原料、库存与器具", () => knowledge(page));
    await test.step("B · 玛格丽特分步练习、按住倾倒、撤销与展示", () => guided(page, links.cocktail));
    await test.step("C · 章节、答题、技法示范和关联配方", () => course(page));
    await test.step("中英术语、缩写、器具和风味检索", () => glossary(page));
    await test.step("独立模式 · 隐藏原方、键盘选酒与实配对照", () => challenge(page, links.cocktail));
    await test.step("实际拖动倾倒、移液、加冰、撤销、重做与重置", () => dragPour(page));
    const drink = await test.step("D · 自由调制、成品分析、保存、修订步骤与难度", () => original(page));
    const copy = await test.step("E · 实验室换料对照、变体与笔记", () => variant(page, links.cocktail));
    await test.step("复查账号、库存、中文步骤、原方、变体及搜索", () => {
        return persisted(page, { ...links, original: drink, variant: copy });
    });
    await test.step("键盘检索 · 即时搜索与断网后的基础检索", () => verifyCatalogSearch(page));
    await test.step("手机、平板、短屏、简化模式、中英文与三套主题", () => devices(page, links.cocktail));
    await test.step("试配 → 操作台 → 实验室保留参数和保存表单", () => exchange(page, links.cocktail));
    await test.step("320 像素手机 · 触控量取、移液与完整制作", () => phonePractice(page, links.cocktail));
    expect(failures).toEqual([]);
    expect([...external]).toEqual([]);
});
