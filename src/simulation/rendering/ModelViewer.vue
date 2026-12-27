<script setup lang="ts">
import { computed, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import { counterMaps } from "./counterMaps";
import { useCanvas } from "@/simulation/rendering/useCanvas";
import { cutaway } from "@/simulation/rendering/schematic";
import type { ViewerProps } from "@/simulation/rendering/types";

const props = defineProps<ViewerProps>();
const { t } = useI18n();
const host = useTemplateRef<HTMLElement>("host");
const { view, active } = useCanvas(
    host,
    () => props.mode,
    async () => {
        const [{ Viewer }, maps] = await Promise.all([import("@/simulation/rendering/viewer"), counterMaps(true)]);
        return (canvas, gl) => new Viewer(canvas, gl, maps, props.model);
    },
);
const outline = computed(() => cutaway(props.model));
const hint = computed(() => {
    if (active.value === "loading") return t("modelViewer.loading");
    return active.value === "simple" ? t("modelViewer.simple") : t("modelViewer.turn");
});
watch(
    () => props.model,
    (id) => view.value?.show(id),
);

let px = 0,
    py = 0;
function start(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    px = e.clientX;
    py = e.clientY;
}
function drag(e: PointerEvent) {
    if (!(e.currentTarget as HTMLElement).hasPointerCapture(e.pointerId)) return;
    view.value?.rotate(e.clientX - px, e.clientY - py);
    px = e.clientX;
    py = e.clientY;
}
</script>

<template>
    <div class="exhibit">
        <div
            ref="host"
            class="exhibit__canvas"
            :tabindex="view ? 0 : -1"
            role="img"
            :aria-label="hint"
            @pointerdown="start"
            @pointermove="drag"
            @keydown.left.prevent="view?.rotate(-30, 0)"
            @keydown.right.prevent="view?.rotate(30, 0)"
            @keydown.up.prevent="view?.rotate(0, 30)"
            @keydown.down.prevent="view?.rotate(0, -30)"
        ></div>
        <svg v-if="active === 'simple'" class="exhibit__drawing" :viewBox="outline.box" aria-hidden="true">
            <path :d="outline.d" :transform="outline.transform" fill="#ffffff14" stroke="#f4d6a1" stroke-width=".24" stroke-linejoin="round" stroke-linecap="round" />
        </svg>
        <span class="exhibit__hint">{{ hint }}</span>
        <div v-if="view" class="exhibit__actions">
            <button type="button" :aria-label="t('modelViewer.farther')" @click="view?.magnify(-0.2)">−</button>
            <button type="button" :aria-label="t('modelViewer.reset')" @click="view?.show(model)">↺</button>
            <button type="button" :aria-label="t('modelViewer.closer')" @click="view?.magnify(0.2)">+</button>
        </div>
    </div>
</template>

<style scoped>
.exhibit {
    position: relative;
    isolation: isolate;
    width: 100%;
    height: 100%;
    min-height: 240px;
    overflow: hidden;
    background: radial-gradient(ellipse at 50% 60%, #4c3b31, #1b1512);
    user-select: none;
    container-type: inline-size;
}
.exhibit__canvas,
.exhibit__drawing {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    touch-action: none;
    cursor: grab;
    outline-offset: -4px;
}
.exhibit__canvas:active {
    cursor: grabbing;
}
.exhibit__hint,
.exhibit__actions {
    position: absolute;
    color: #fff7eb;
    background: #16120eb8;
    border: 1px solid #ffffff21;
    border-radius: 5px;
    backdrop-filter: blur(6px);
}
.exhibit__hint {
    left: 12px;
    bottom: 12px;
    padding: 4px 8px;
    font-size: 12px;
    pointer-events: none;
}
.exhibit__actions {
    display: flex;
    top: 12px;
    right: 12px;
    overflow: hidden;
}
.exhibit__actions button {
    appearance: none;
    border: 0;
    cursor: pointer;
    font-size: 19px;
    line-height: 1;
    padding: 0;
    background: none;
    color: inherit;
    width: 34px;
    height: 34px;
    outline-offset: -3px;
}
.exhibit__actions button:hover {
    background: #fff2;
}
@container (max-width:390px) {
    .exhibit__actions {
        top: 7px;
        right: 7px;
    }
    .exhibit__actions button {
        width: 30px;
        height: 30px;
    }
    .exhibit__hint {
        bottom: 7px;
        left: 7px;
        font-size: 11px;
    }
}
</style>
