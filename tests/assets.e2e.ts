// Run from frontend with Node 24. No account or external network access needed.
import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "@playwright/test";

const dev = process.argv.includes("--dev");
const upgrade = process.argv.includes("--upgrade");
assert(!(dev && upgrade), "Service worker upgrades require a production build");
const origin = new URL(process.env.BASE_URL || (dev ? "http://127.0.0.1:5173" : "http://localhost:8080")).origin;
assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname), "Use a local instance");
const paths = (await readdir(join(import.meta.dirname, "../public"), { recursive: true }))
    .filter((name) => /\.(woff2|png|webp|jpe?g|svg|ico|gif)$/i.test(name))
    .map((name) => "/" + name.replaceAll("\\", "/"));
const browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL,
    headless: true,
    // Block name resolution for other hosts, including worker requests outside page routes.
    args: ["--disable-background-networking", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost"],
});
try {
    const context = await browser.newContext();
    const errors: string[] = [];
    const requested = new Set<string>();
    await context.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.origin === origin) return route.continue();
        errors.push("External request to " + url.host);
        return route.abort();
    });
    context.on("request", (r) => {
        const url = new URL(r.url());
        if (!/^https?:$/.test(url.protocol)) return;
        if (url.origin !== origin) errors.push("External host " + url.host);
        requested.add(url.pathname);
    });
    context.on("requestfailed", (r) => errors.push(new URL(r.url()).pathname + " " + r.failure()?.errorText));
    context.on("response", (r) => {
        if (r.status() >= 400) errors.push(new URL(r.url()).pathname + " HTTP " + r.status());
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(origin + "/login");
    const form = page.locator('input[type="password"]');
    await form.waitFor();
    // Prompt mode activates the first worker without taking over documents
    // opened before its installation. The next navigation must be controlled.
    if (!dev) {
        const ready = page.evaluate(async () => !!(await navigator.serviceWorker.ready).active);
        assert(await Promise.race([ready, delay(30_000, false, { ref: false })]), "No active worker after 30 seconds");
    }
    const login = await page.reload({ waitUntil: "networkidle" });
    await form.waitFor();
    assert.equal(login?.fromServiceWorker(), !dev, "Unexpected navigation source");
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-CN");
    const icon = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
    assert(icon && paths.includes(new URL(icon, origin).pathname), "Missing apple-touch-icon");
    const fonts = await page.evaluate(
        async (assets) => {
            for (const src of assets) {
                if (src.endsWith(".woff2")) {
                    await new FontFace("probe", "url(" + src + ")").load();
                } else {
                    const image = new Image();
                    image.src = src;
                    await image.decode();
                }
            }
            return assets.filter((name) => name.endsWith(".woff2")).length;
        },
        upgrade ? [] : paths,
    );
    if (upgrade) {
        const entry = page.locator('script[type="module"][src]').first();
        const initial = await entry.getAttribute("src");
        assert(initial);
        const draft = page.locator('input[type="email"], input[type="text"]').first();
        const notice = page.locator(".update-notice");
        await draft.fill("unsaved");
        const other = await context.newPage();
        other.on("pageerror", (e) => errors.push(e.message));
        await other.goto(origin + "/login", { waitUntil: "networkidle" });
        const otherDraft = other.locator('input[type="email"], input[type="text"]').first();
        await otherDraft.fill("keep");
        assert.equal(await other.locator('script[type="module"][src]').first().getAttribute("src"), initial);
        assert.equal(await notice.count(), 0);
        const cli = createInterface({ input: process.stdin, output: process.stdout });
        try {
            await cli.question("请在同一地址部署新前端并等待服务就绪，按回车继续。");
        } finally {
            cli.close();
        }
        await page.evaluate(async () => {
            const registration = await navigator.serviceWorker.ready;
            await registration.update();
        });
        await notice.waitFor();
        await other.locator(".update-notice").waitFor();
        assert.equal(await page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting), true);
        assert.equal(await draft.inputValue(), "unsaved");
        assert.equal(await entry.getAttribute("src"), initial);
        let reloads = 0;
        page.on("request", (request) => {
            if (request.isNavigationRequest()) reloads++;
        });
        await notice.locator(".cta").click();
        await page.waitForFunction((oldPath) => {
            const script = document.querySelector('script[type="module"][src]');
            return !!script && script.getAttribute("src") !== oldPath;
        }, initial);
        await form.waitFor();
        await page.waitForLoadState("networkidle");
        assert.equal(await notice.count(), 0);
        assert.equal(await page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting), false);
        assert.equal(reloads, 1, "The active tab must reload exactly once");
        assert.equal(await otherDraft.inputValue(), "keep", "The other tab must retain unsaved input");
        await other.locator(".update-notice .text-btn").click();
        assert.equal(await other.locator(".update-notice").count(), 0);
        assert.equal(await otherDraft.inputValue(), "keep");
        await other.close();
        console.log("Confirmed prompt retained unsaved input before the switch", initial, "→", await entry.getAttribute("src"));
    } else if (!dev) {
        const manifest = await page.evaluate(async () => {
            const href = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href;
            const { lang, icons } = await (await fetch(href)).json();
            for (const icon of icons) {
                const image = new Image();
                image.src = new URL(icon.src, href).href;
                await image.decode();
                if (icon.sizes !== image.naturalWidth + "x" + image.naturalHeight) throw new Error("Manifest size mismatch for " + icon.src);
            }
            return { lang, count: icons.length };
        });
        assert.equal(manifest.lang, "zh-CN");
        assert(manifest.count > 0);
        const cached = await page.evaluate(async () => {
            const names = await caches.keys();
            const requests = await Promise.all(names.map(async (key) => (await caches.open(key)).keys()));
            return requests.flat().map((r) => new URL(r.url).pathname);
        });
        assert(cached.includes("/index.html"), "App entry was not precached");
        assert.deepEqual(
            cached.filter((p) => /^\/(?:bar|search|api|config\.js)(?:\/|$)/.test(p)),
            [],
        );
        const [config, configBytes] = await Promise.all([
            page.waitForResponse(origin + "/config.js"),
            page.evaluate(async () => (await (await fetch("/config.js", { cache: "no-store" })).arrayBuffer()).byteLength),
        ]);
        assert(configBytes > 0);
        assert(!config.fromServiceWorker() && config.ok(), "config.js must come from the server");
        assert.match(config.headers()["cache-control"] ?? "", /no-store/);
        const main = await page.locator('script[type="module"][src]').first().getAttribute("src");
        assert(main && cached.includes(new URL(main, origin).pathname));
        const entry = new URL(main, origin);
        assert.equal(entry.origin, origin);
        const read = (encoding: string) => context.request.get(entry.href, { headers: { "Accept-Encoding": encoding }, maxRedirects: 0 });
        const compressed = await read("gzip");
        const plain = await read("identity");
        assert.equal(compressed.headers()["content-encoding"], "gzip");
        assert.match(compressed.headers().vary ?? "", /accept-encoding/i);
        assert.equal(plain.headers()["content-encoding"], undefined);
        assert.deepEqual(await compressed.body(), await plain.body());
        assert.match(plain.headers()["cache-control"] ?? "", /immutable/);
        await context.setOffline(true);
        const [script, scriptBytes] = await Promise.all([
            page.waitForResponse(new URL(main, origin).href),
            page.evaluate(async (path) => (await (await fetch(path)).arrayBuffer()).byteLength, main),
        ]);
        assert(scriptBytes > 0);
        assert(script.ok() && script.fromServiceWorker(), "Cached application script unavailable offline");
        await context.setOffline(false);
        const api = await page.goto(origin + "/bar/api/server/version");
        assert(api && api.ok() && !api.fromServiceWorker(), "API navigation intercepted");
        assert.match(api.headers()["content-type"] ?? "", /application\/json/);
        console.log("Service worker precached", cached.length, "entries. API and runtime config bypassed it.");
    }
    assert.deepEqual(errors, []);
    if (!upgrade) console.log(origin, "login and reload passed.", requested.size, "local paths,", fonts, "fonts and", paths.length - fonts, "images decoded.");
} finally {
    await browser.close();
}
