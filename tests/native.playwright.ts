import { defineConfig } from "@playwright/test";
import { tmpdir } from "node:os";
import { join } from "node:path";

// This suite creates accounts and a private bar in its dedicated local Compose installation.
export default defineConfig({
    testDir: ".",
    testMatch: "native.e2e.ts",
    outputDir: join(tmpdir(), "bar-expand-nativeqa", String(process.pid)),
    reporter: "line",
    preserveOutput: "never",
    workers: 1,
    timeout: 420000,
    expect: { timeout: 18000 },
    use: {
        baseURL: "http://127.0.0.1:18086",
        locale: "zh-CN",
        channel: process.env.BAR_BROWSER,
        viewport: { width: 1440, height: 960 },
        actionTimeout: 18000,
        navigationTimeout: 45000,
        serviceWorkers: "block",
        trace: "off",
    },
});
