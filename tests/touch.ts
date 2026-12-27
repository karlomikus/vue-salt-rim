import type { CDPSession } from "@playwright/test";

export type Point = { x: number; y: number };

export async function touch(cdp: CDPSession, type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", p?: Point) {
    await cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: p ? [{ ...p, id: 1, radiusX: 7, radiusY: 7, force: 0.75 }] : [],
    });
}

export async function move(cdp: CDPSession, from: Point, to: Point) {
    await touch(cdp, "touchStart", from);
    for (let i = 1; i <= 7; i++) {
        await touch(cdp, "touchMove", { x: from.x + ((to.x - from.x) * i) / 7, y: from.y + ((to.y - from.y) * i) / 7 });
    }
}
