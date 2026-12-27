import { h, render } from "vue";
import type { Controls } from "@/simulation/rendering/interaction";
import type { Frame } from "@/simulation/rendering/motion";
import type { SceneProps } from "@/simulation/rendering/types";
import type { Stage } from "@/simulation/rendering/stage";
import { simpleLayout } from "@/simulation/rendering/simple";
import SimpleStage from "@/simulation/rendering/SimpleStage.vue";

const pixels = 900;

// Render only the existing SVG illustration. Using a detached element keeps
// browser zoom, CSS transforms, controls and accessible labels out of the photo.
async function diagram(ctx: CanvasRenderingContext2D, frame: Frame) {
    const root = document.createElement("div");
    const anchors = simpleLayout(frame, pixels, pixels);
    const base = anchors[0]!;
    const props = { frame, anchors, controls: { yaw: 0, elevation: 0 }, width: pixels, height: pixels };
    let url: string;
    try {
        render(h(SimpleStage, props), root);
        const svg = root.querySelector("svg")!;
        svg.setAttribute("width", String(pixels));
        svg.setAttribute("height", String(pixels));
        const source = new XMLSerializer().serializeToString(svg);
        url = URL.createObjectURL(new Blob([source], { type: "image/svg+xml" }));
    } finally {
        render(null, root);
    }
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const glow = ctx.createRadialGradient(base.x, base.y * 0.72, 20, base.x, base.y * 0.72, pixels * 0.72);
        glow.addColorStop(0, "#5a4030");
        glow.addColorStop(1, "#181615");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, pixels, pixels);
        ctx.fillStyle = "rgba(9,5,2,.35)";
        ctx.beginPath();
        ctx.ellipse(base.x, base.y + 6, base.radius * 1.16, 15, 0, 0, 2 * Math.PI);
        ctx.fill();
        ctx.drawImage(image, 0, 0);
    } finally {
        URL.revokeObjectURL(url);
    }
}

export async function photograph(input: SceneProps, current: Frame, controls: Controls, stage?: Stage): Promise<Blob | null> {
    // A save can arrive before the finish animation ends. Frame the committed
    // recipe at rest without advancing its clock or completing a step.
    const still: Frame = {
        ...current,
        ...input,
        view: "front",
        destination: "glass",
        finished: true,
        active: false,
        cue: undefined,
        progress: 1,
        dt: 0,
        agitation: 0,
        lifted: 0,
        flowing: 0,
    };
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = pixels;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return null;
    if (stage) stage.portrait(ctx, still, current, controls);
    else await diagram(ctx, still);
    return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.92));
}
