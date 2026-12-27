import { useMemoize } from "@vueuse/core";
import { counterMaps } from "./counterMaps";

// Share only the immutable module and decoded images. Canvas, GPU resources
// and recipe state belong to each mounted scene.
const assets = useMemoize(async () => {
    const [{ Stage }, maps] = await Promise.all([import("./stage"), counterMaps()]);
    return (canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) => new Stage(canvas, gl, maps);
});

export function loadStage() {
    const pending = assets();
    // A failed preload must not prevent a new attempt after reconnecting.
    pending.catch(assets.clear);
    return pending;
}
