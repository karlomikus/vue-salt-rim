import path from "node:path";
import { createServer } from "vite";
import vue from "@vitejs/plugin-vue";

// Serve the actual components with a local, account-free Vue test harness.
export async function createSceneServer(port: number) {
    const root = path.resolve(import.meta.dirname, "..");
    const server = await createServer({
        configFile: false,
        root,
        plugins: [
            vue(),
            {
                name: "scene-component-test",
                configureServer(dev) {
                    dev.middlewares.use("/__render", (_req, res) => {
                        res.setHeader("Content-Type", "text/html");
                        res.end(
                            '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="data:,"></head><body style="margin:0"><div id="root" style="height:100vh"></div><script type="module" src="/tests/rendering.fixture.ts"></script></body></html>',
                        );
                    });
                },
            },
        ],
        resolve: { alias: { "@": path.join(root, "src"), "@catalog": path.resolve(root, "./resources/data/knowledge") } },
        // A long-running drag must be measured against a single build, even when locale files are being edited.
        server: { host: "127.0.0.1", port, hmr: false, watch: null, fs: { allow: [root, path.resolve(root, "./resources/data/knowledge")] } },
        cacheDir: path.join(root, "node_modules/.vite-rendering-" + port),
        optimizeDeps: { entries: ["tests/rendering.fixture.ts"] },
    });
    await server.listen();
    const url = server.resolvedUrls!.local[0]!;
    return { server, url };
}
