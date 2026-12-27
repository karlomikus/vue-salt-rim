// Rebuild the static bar surfaces after editing the patterns below.
// Run from frontend with PLAYWRIGHT_CHANNEL=chrome or Playwright Chromium.
import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
const output = new URL("../src/simulation/rendering/textures/", import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
try {
    const page = await browser.newPage();
    const maps = await page.evaluate(() => {
        function texture(w, h, draw) {
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            draw(canvas.getContext("2d"));
            return canvas;
        }
        // Warm, out-of-focus reflected light behind the bench. A deterministic pattern
        // keeps highlights fixed to the room when the user moves the camera.
        function backbar() {
            return texture(1536, 512, (ctx) => {
                ctx.fillStyle = "#150f0c";
                ctx.fillRect(0, 0, 1536, 512);
                for (let row = 0; row < 3; row++) {
                    const y = 170 + row * 170;
                    const glow = ctx.createLinearGradient(0, y - 160, 0, y);
                    glow.addColorStop(0, "#0e0d0e");
                    glow.addColorStop(0.55, "#342117");
                    glow.addColorStop(0.92, "#9c5621");
                    glow.addColorStop(1, "#28160d");
                    ctx.fillStyle = glow;
                    ctx.fillRect(0, y - 160, 1536, 160);
                    for (let i = 0; i < 44; i++) {
                        const x = i * 36,
                            phase = i * 133 + row * 104;
                        const h = 82 + Math.cos(phase) * 27,
                            w = 22 + Math.cos(phase * 31) * 4;
                        const color = ["#101717", "#5e3219", "#753c19", "#0d1011", "#20211d", "#2f1915"][(i + row * 5) % 6];
                        ctx.fillStyle = color;
                        ctx.beginPath();
                        ctx.roundRect(x, y - h, w, h, [9, 9, 1, 1]);
                        ctx.fill();
                        ctx.fillRect(x + w * 0.34, y - h - 31, w * 0.32, 35);
                        ctx.fillStyle = "rgba(255,204,125,.45)";
                        ctx.fillRect(x + 1, y - h + 6, 2, h * 0.63);
                        ctx.fillStyle = "rgba(240,208,155,.24)";
                        ctx.fillRect(x + 1, y - 45, w - 2, 24);
                        ctx.fillStyle = "#100f11";
                        ctx.fillRect(x + w * 0.32, y - h - 35, w * 0.36, 12);
                    }
                    ctx.fillStyle = "#ffbf78";
                    ctx.fillRect(0, y, 1536, 3);
                    ctx.fillStyle = "#31231d";
                    ctx.fillRect(0, y + 3, 1536, 8);
                }
                ctx.filter = "blur(9px)";
                ctx.drawImage(ctx.canvas, -18, -10, 1572, 532);
                ctx.filter = "none";
                const shade = ctx.createLinearGradient(0, 0, 0, 512);
                shade.addColorStop(0, "rgba(24,15,12,.6)");
                shade.addColorStop(0.63, "rgba(8,8,10,.32)");
                shade.addColorStop(1, "rgba(17,15,14,.65)");
                ctx.fillStyle = shade;
                ctx.fillRect(0, 0, 1536, 512);
                for (let i = 0; i < 62; i++) {
                    const x = 768 + 757 * Math.sin(47 * i),
                        y = 254 + 249 * Math.cos(23 * i),
                        r = 3 + 4 * (1 + Math.sin(i));
                    const bokeh = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
                    const color = i % 5 === 0 ? "192,229,230" : "255,177,84";
                    bokeh.addColorStop(0, "rgba(" + color + ",.61)");
                    bokeh.addColorStop(0.28, "rgba(" + color + ",.48)");
                    bokeh.addColorStop(0.4, "rgba(" + color + ",.13)");
                    bokeh.addColorStop(1, "rgba(" + color + ",0)");
                    ctx.fillStyle = bokeh;
                    ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
                }
            });
        }

        function walnut() {
            return texture(1536, 768, (ctx) => {
                const g = ctx.createLinearGradient(0, 0, 0, 768);
                g.addColorStop(0, "#1a1210");
                g.addColorStop(0.24, "#854826");
                g.addColorStop(0.48, "#5d3220");
                g.addColorStop(0.72, "#77462b");
                g.addColorStop(1, "#20140f");
                ctx.fillStyle = g;
                ctx.fillRect(0, 0, 1536, 768);
                for (let i = 0; i < 4000; i++) {
                    const y = i * 0.192,
                        k = Math.sin(i * 2.7);
                    ctx.strokeStyle = k > 0 ? "rgba(222,145,78,.104)" : "rgba(29,11,5,.126)";
                    ctx.lineWidth = 0.24 + Math.abs(k) * 1.26;
                    ctx.beginPath();
                    for (let x = 0; x <= 1536; x += 16) {
                        const l = y + 2 * Math.sin(0.012 * x + 0.076 * y) + 4 * Math.sin(0.006 * x + 0.009 * y) + k * Math.cos(x * 0.015);
                        ctx.lineTo(x, l);
                    }
                    ctx.stroke();
                }
                for (let y = 95; y < 768; y += 124) {
                    ctx.fillStyle = "rgba(30,14,5,.64)";
                    ctx.fillRect(0, y, 1536, 1.65);
                    ctx.fillStyle = "rgba(230,166,120,.4)";
                    ctx.fillRect(0, y + 2, 1536, 0.85);
                }
            });
        }

        function mat() {
            return texture(1536, 512, (ctx) => {
                ctx.beginPath();
                ctx.roundRect(0, 0, 1536, 512, 22);
                ctx.clip();
                ctx.fillStyle = "#181a19";
                ctx.fillRect(0, 0, 1536, 512);
                ctx.strokeStyle = "#453d2f";
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.roundRect(10, 10, 1516, 492, 16);
                ctx.stroke();
                ctx.strokeStyle = "#8c704e";
                ctx.lineWidth = 1.5;
                ctx.setLineDash([5, 5]);
                ctx.beginPath();
                ctx.roundRect(17, 17, 1502, 478, 12);
                ctx.stroke();
                for (let i = 0; i < 240000; i++) {
                    const a = Math.sin(i * 1.213) * 11117,
                        b = Math.sin(i * 0.23) * 7425;
                    ctx.fillStyle = a > b ? "rgba(238,209,167,.043)" : "rgba(0,0,0,.36)";
                    ctx.fillRect((a - Math.floor(a)) * 1536, (b - Math.floor(b)) * 512, 1.6, 1);
                }
            });
        }

        return Object.fromEntries(
            [
                ["backbar", backbar()],
                ["walnut", walnut()],
                ["mat", mat()],
            ].map(([name, canvas]) => [name, canvas.toDataURL("image/webp", 0.96).split(",")[1]]),
        );
    });
    for (const [name, data] of Object.entries(maps)) {
        await writeFile(new URL(name + ".webp", output), Buffer.from(data, "base64"));
    }
} finally {
    await browser.close();
}
