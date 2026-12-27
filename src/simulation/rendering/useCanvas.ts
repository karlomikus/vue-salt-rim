import { onMounted, ref, shallowRef, watch, type Ref } from "vue";
import type { SceneProps } from "@/simulation/rendering/types";

type WebGLView = {
    resize(width: number, height: number): void;
    dispose(): void;
};

// Keep the optional WebGL chunk out of the first page and out of simple mode.
// Context loss leaves all recipe state with the caller and input still available.
export function useCanvas<T extends WebGLView>(
    host: Ref<HTMLElement | null>,
    mode: () => SceneProps["mode"],
    load: () => Promise<(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext) => T>,
    resized?: () => void,
) {
    const view = shallowRef<T>();
    const active = ref<"loading" | "simple" | "3d">("loading");
    onMounted(() => {
        watch(
            mode,
            async (next, _, onCleanup) => {
                if (next === "simple") {
                    active.value = "simple";
                    return;
                }
                active.value = "loading";
                const parent = host.value!;
                const canvas = document.createElement("canvas");
                canvas.style.cssText = "display:block;width:100%;height:100%;pointer-events:none";
                // copyFramebufferToTexture requires matching RGBA channel counts.
                const gl = canvas.getContext("webgl2", { antialias: true, alpha: true });
                if (!gl) {
                    active.value = "simple";
                    return;
                }
                let cancelled = false;
                const observer = new ResizeObserver((entries) => {
                    const { width, height } = entries[0]!.contentRect;
                    if (width > 0 && height > 0) {
                        view.value?.resize(width, height);
                        resized?.();
                    }
                });
                const cleanup = () => {
                    cancelled = true;
                    observer.disconnect();
                    canvas.removeEventListener("webglcontextlost", lost);
                    view.value?.dispose();
                    view.value = undefined;
                    if (!gl.isContextLost()) gl.getExtension("WEBGL_lose_context")?.loseContext();
                    canvas.remove();
                };
                const lost = () => {
                    cleanup();
                    active.value = "simple";
                };
                canvas.addEventListener("webglcontextlost", lost);
                onCleanup(() => {
                    if (!cancelled) cleanup();
                });
                try {
                    const build = await load();
                    // A route or mode may have changed during the lazy import.
                    // Never construct a renderer on its already released GL.
                    if (cancelled) return;
                    view.value = build(canvas, gl);
                    parent.append(canvas);
                    observer.observe(parent);
                    active.value = "3d";
                } catch (error) {
                    if (!cancelled) {
                        console.warn("3D", error);
                        lost();
                    }
                }
            },
            { immediate: true },
        );
    });
    return { view, active };
}
