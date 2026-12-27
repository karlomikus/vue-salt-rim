import { expect, type Page } from "@playwright/test";
import { capture } from "./journeys.ts";
import { move, touch } from "./touch.ts";

// Keep the desktop journey intact and reuse its account only in browser memory.
export async function phonePractice(origin: Page, cocktail: string) {
    const browser = origin.context().browser()!;
    const baseURL = new URL(origin.url()).origin;
    const ctx = await browser.newContext({
        storageState: await origin.context().storageState(),
        baseURL,
        locale: "zh-CN",
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 1,
        viewport: { width: 320, height: 704 },
        serviceWorkers: "block",
    });
    ctx.setDefaultTimeout(18000);
    const failures: string[] = [];
    const page = await ctx.newPage();
    page.on("pageerror", (e) => failures.push(e.message));
    page.on("response", (r) => {
        if (r.status() >= 400) failures.push(r.status() + " " + new URL(r.url()).pathname);
    });
    page.on("request", (r) => {
        const u = new URL(r.url());
        if (u.protocol.startsWith("http") && (baseURL !== u.origin || r.method() !== "GET")) failures.push(r.method() + " " + u.pathname);
    });
    try {
        const cdp = await ctx.newCDPSession(page);
        await page.goto(cocktail);
        await page.getByTestId("simulate").tap();
        const scene = page.locator(".bar-scene");
        await expect(scene).toBeVisible();
        await page.locator(".sound-tools select").selectOption("3d");
        await expect(scene).toHaveAttribute("data-mode", "3d");
        const action = page.getByTestId("execute-step");
        const progress = page.locator(".current-step progress");
        const checkStep = async (i: number) => {
            await expect(action).toBeEnabled();
            await expect(progress).toHaveAttribute("value", String(i - 1));
        };
        const cup = (id: string) => page.locator('[data-vessel="' + id + '"] span');
        const center = async (id: string) => {
            const el = scene.locator('[data-item="' + id + '"]');
            await expect(el).toBeInViewport();
            const rect = (await el.boundingBox())!;
            return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
        };
        for (let i = 1; i <= 3; i++) {
            await checkStep(i);
            await action.tap();
        }
        await checkStep(4);
        await scene.evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
        await page.waitForTimeout(420);
        const y = await page.evaluate(() => scrollY);
        const jigger = await center("jigger");
        await move(cdp, await center("bottle"), { x: jigger.x, y: jigger.y - 62 });
        const level = async () => parseFloat(await cup("jigger").innerText());
        await expect.poll(level, { intervals: [65], timeout: 10000 }).toBeGreaterThan(2);
        await expect.poll(level, { intervals: [80], timeout: 15000 }).toBe(60);
        await touch(cdp, "touchEnd");
        await checkStep(5);
        await expect(cup("jigger")).toHaveText("60 ml");
        await page.waitForTimeout(320);
        await move(cdp, await center("jigger"), await center("shaker"));
        await touch(cdp, "touchEnd");
        await checkStep(6);
        await expect(cup("jigger")).toHaveText("0 ml");
        await expect(cup("shaker")).toHaveText("60 ml");
        expect(await page.evaluate(() => scrollY)).toBe(y);
        const strip = page.locator(".cup-strip");
        expect(await strip.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
        await scene.evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }));
        await capture(page, "26-phone-transfer");
        const volumeControl = page.getByRole("slider", { name: "音效音量" });
        await expect(volumeControl).toBeVisible();
        await volumeControl.fill("0.18");
        await expect(volumeControl).toHaveValue("0.18");
        for (let i = 6; i <= 13; i++) {
            await checkStep(i);
            await action.tap();
        }
        await expect(page.getByTestId("save-mix")).toBeEnabled();
        const volume = parseFloat(await cup("glass").innerText());
        expect(volume).toBe(137.5);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
        await expect(cup("shaker")).toHaveText("0 ml");
        await expect(page.getByTestId("next-step")).toHaveCount(0);
        console.log("320 px, 13 touch steps, 60 ml measured and transferred, " + volume + " ml served");
        expect(failures).toEqual([]);
    } finally {
        await ctx.close();
    }
}
