import { defineConfig } from "@playwright/test";

// A real, private installation with registration enabled. No external test servers.
const url = new URL(process.env.BAR_TEST_URL || "http://localhost:18083");
if (!["127.0.0.1", "localhost"].includes(url.hostname) || !url.port) throw new Error("Use a local Compose origin with an explicit port");

export default defineConfig({
    testDir: "tests",
    testMatch: "acceptance.e2e.ts",
    workers: 1,
    timeout: 480000,
    expect: { timeout: 15000 },
    reporter: "line",
    use: {
        baseURL: url.origin,
        locale: "zh-CN",
        channel: process.env.BAR_BROWSER,
        viewport: { width: 1500, height: 960 },
        actionTimeout: 18000,
        navigationTimeout: 30000,
        trace: "off",
        launchOptions: { args: ["--enable-unsafe-swiftshader"] },
    },
});
