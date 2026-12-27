import { expect, type Page, type Route } from "@playwright/test";

const aliases = [
    ["Gin and Tonic", "金汤力"],
    ["Ramos Gin Fizz", "拉莫斯金菲士"],
    ["Whisky Sour", "威士忌酸"],
    ["Pina Colada", "椰林飘香"],
    ["Boston Sour", "威士忌酸"],
    ["Creme de cassis", "黑加仑利口酒"],
    ["甜酒", "利口酒"],
    ["Liqueur", "利口酒"],
    ["利口酒", "利口酒"],
    ["Bitters", "苦精"],
] as const;

export async function verifyCatalogSearch(page: Page) {
    const pattern = "**/multi-search*";
    const offline = (route: Route) => route.abort();
    for (const mode of ["即时搜索", "基础搜索"]) {
        if (mode === "基础搜索") await page.route(pattern, offline);
        try {
            await page.goto("/cocktails");
            await expect(page.locator(".cocktail-grid-item").first()).toBeVisible();
            await page.keyboard.press("Control+k");
            const picker = page.locator(".site-autocomplete");
            const input = picker.locator('input[type="search"]');
            const first = picker.locator(".site-autocomplete__results a").first();
            for (const [query, title] of aliases) {
                await input.fill(query);
                await expect(first.locator("b")).toHaveText(title);
                await expect(picker.locator("footer")).toContainText(mode);
            }
            await input.press("ArrowDown");
            await expect(first).toBeFocused();
            await page.keyboard.press("ArrowUp");
            await expect(input).toBeFocused();
            await input.press("Escape");
            await expect(picker).toBeHidden();
        } finally {
            if (mode === "基础搜索") await page.unroute(pattern, offline);
        }
    }
}
