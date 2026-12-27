<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from "vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { loadStage } from "./loadStage";
import { useCanvas } from "@/simulation/rendering/useCanvas";
import { Foley } from "@/simulation/rendering/audio";
import { aim, findItem, isVessel, activeTool, markerLayout, type Anchor, type Controls } from "@/simulation/rendering/interaction";
import gear from "@catalog/gear.json";
import { clamp, Motion, type Frame } from "@/simulation/rendering/motion";
import { simpleLayout } from "@/simulation/rendering/simple";
import { photograph } from "@/simulation/rendering/photograph";
import SimpleStage from "@/simulation/rendering/SimpleStage.vue";
import type { SceneItem, SceneProps, SceneEvents, VesselId } from "@/simulation/rendering/types";

const props = defineProps<SceneProps>();
const emit = defineEmits<SceneEvents>();
const { t, gearName } = useBarLanguage();

const host = useTemplateRef<HTMLElement>("host");
const bench = useTemplateRef<HTMLElement>("bench");
const anchors = shallowRef<Anchor[]>([]);
const frame = shallowRef<Frame>();
const w = ref(0),
    h = ref(0);
const markers = computed(() => markerLayout(anchors.value, w.value, h.value));
const controls = shallowRef<Controls>({ yaw: 0, elevation: 0 });
const player = new Foley();
const sequence = new Motion(props, (id) => emit("done", id));
const toolNames = new Map(Object.entries(gear.utensils).map(([en, g]) => [g.model, en]));
const { active, view } = useCanvas(host, () => props.mode, loadStage, schedule);
let pending = 0,
    paintAfter = 0,
    wasLive = false,
    lastId: number | undefined,
    lastVolume = 0;
let observer: ResizeObserver | undefined, visibility: IntersectionObserver | undefined;
let visible = true;
let pointer: { id: number; x: number; y: number; item?: SceneItem; dragged: boolean; anchors: Anchor[] } | undefined;
let reduced = false;
let pourTimer: number | undefined,
    pouringTo: VesselId | undefined,
    calibrated = false;

function schedule() {
    if (!pending && visible) pending = requestAnimationFrame(draw);
}

function draw(now: number) {
    pending = 0;
    // The simple renderer can become active before ResizeObserver's first
    // callback. Never expose draggable buttons with all centres at (0, 0).
    if (active.value === "loading" || !w.value || !h.value) return;
    if (now < paintAfter) {
        schedule();
        return;
    }
    const next = sequence.sample(now, reduced);
    const paint = view.value?.render(next, controls.value);
    anchors.value = paint?.anchors ?? simpleLayout(next, w.value, h.value);
    frame.value = next;
    // Stop on a still scene. Bubbles and settling ice need fewer updates
    // than manipulation on 120 Hz and 144 Hz displays.
    const animate = next.active || paint?.moving || (!view.value && Object.values(next.vessels).some((v) => v.bubbles));
    paintAfter = animate ? now + (next.active ? 11 : 23) : 0;
    if (animate) schedule();
}

watch(active, (mode) => {
    end();
    anchors.value = [];
    frame.value = undefined;
    if (mode !== "loading") {
        emit("mode", mode);
        schedule();
    }
});
watch(
    () => props.readonly,
    (passive) => {
        if (passive) {
            end();
            controls.value = { ...controls.value, hover: undefined };
        }
    },
);
watch(
    () => props.view,
    () => {
        controls.value = { ...controls.value, yaw: 0, elevation: 0 };
    },
);
watch(
    props,
    () => {
        const cue = props.cue;
        sequence.change(props, performance.now());
        const volume = props.volume ?? 0.45;
        if (volume !== lastVolume) player.level(volume);
        if (wasLive && !cue?.live) {
            player.stop();
            if (pouringTo) {
                calibrated = true;
                controls.value = { ...controls.value, drag: undefined, hover: undefined };
            }
        }
        if (cue && (cue.id !== lastId || (cue.live && !lastVolume && volume))) player.play(cue, props.bottle?.kind === "soda" || props.bottle?.kind === "tonic", reduced);
        lastVolume = volume;
        wasLive = !!cue?.live;
        lastId = cue?.id;
        schedule();
    },
    { deep: true },
);

function coordinate(event: PointerEvent) {
    const box = bench.value!.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
}
function pick(event: PointerEvent, x: number, y: number) {
    const button = (event.target as HTMLElement).closest<HTMLElement>("[data-item]");
    return (button?.dataset.item as SceneItem | undefined) ?? view.value?.hit(x, y) ?? findItem(anchors.value, x, y);
}

// Freeze the original destination labels along with the projected vessels.
// Pointer capture sends later events to the bench. The moving camera can
// also move the live label away from a stationary finger while pouring.
function dragTargets() {
    const rect = bench.value!.getBoundingClientRect();
    return anchors.value.map((a) => {
        if (!isVessel(a.item)) return a;
        const b = bench.value!.querySelector<HTMLElement>('[data-item="' + a.item + '"]')!.getBoundingClientRect();
        return { ...a, label: { left: b.left - rect.left, right: b.right - rect.left, top: b.top - rect.top, bottom: b.bottom - rect.top } };
    });
}
function begin(event: PointerEvent) {
    if (event.button !== 0 || !event.isPrimary) return;
    const { x, y } = coordinate(event);
    const item = pick(event, x, y);
    if (props.readonly && (item || active.value === "simple")) return;
    calibrated = false;
    pointer = { id: event.pointerId, x, y, item, dragged: false, anchors: item ? dragTargets() : anchors.value };
    bench.value!.setPointerCapture(event.pointerId);
}
function orbit(x: number, y: number) {
    const old = controls.value;
    controls.value = { ...old, yaw: clamp(old.yaw + x, -0.49, 0.49), elevation: clamp(old.elevation + y, -0.141, 0.63), hover: undefined };
    schedule();
}
function stopPour() {
    window.clearTimeout(pourTimer);
    if (!pouringTo) return;
    pouringTo = undefined;
    emit("pour", null);
}
function move(event: PointerEvent) {
    const { x, y } = coordinate(event);
    if (!pointer) {
        if (props.readonly) return;
        const hover = pick(event, x, y);
        if (hover !== controls.value.hover) {
            controls.value = { ...controls.value, hover };
            schedule();
        }
        return;
    }
    if (pointer.id !== event.pointerId) return;
    if (calibrated) return;
    const dx = x - pointer.x,
        dy = y - pointer.y;
    if (!pointer.dragged && Math.hypot(dx, dy) < 5) return;
    pointer.dragged = true;
    if (!pointer.item) {
        orbit(-dx * 0.004, dy * 0.004);
        pointer.x = x;
        pointer.y = y;
        return;
    }
    const drag = aim(pointer.anchors, pointer.item, x, y);
    const old = controls.value.drag;
    controls.value = { ...controls.value, drag, hover: drag.over };
    if (drag.item === "bottle" && old?.over !== drag.over) {
        // Moving across a jigger en route to the shaker must not pour into it.
        stopPour();
        const to = drag.over;
        if (to) {
            pourTimer = window.setTimeout(() => {
                pouringTo = to;
                emit("pour", to);
            }, 125);
        }
    }
    schedule();
}
function end(event?: PointerEvent) {
    if (!pointer || (event && event.pointerId !== pointer.id)) return;
    const { item, dragged, id } = pointer;
    const { drag } = controls.value;
    pointer = undefined;
    if (bench.value?.hasPointerCapture(id)) bench.value.releasePointerCapture(id);
    stopPour();
    controls.value = { ...controls.value, drag: undefined, hover: undefined };
    if (event?.type === "pointerup" && item) {
        if (!dragged) emit("pick", item);
        else if (item !== "bottle" && drag?.over) emit("drop", item, drag.over);
    }
    schedule();
}
function leave() {
    if (pointer) return;
    controls.value = { ...controls.value, hover: undefined };
    schedule();
}
function blur() {
    end();
}
const instructions = computed(() => {
    if (props.readonly) return active.value === "simple" ? t("scene.lessonSimple") : t("scene.lesson");
    return active.value === "simple" ? t("scene.simple") : t("scene.bench");
});
function caption(item: SceneItem) {
    if (item === "bottle") return props.bottle?.name ?? (props.readonly ? t("scene.ingredient") : t("scene.bottle"));
    if (item === "tool" && frame.value) {
        const name = toolNames.get(activeTool(frame.value))!;
        return gearName(name);
    }
    if (item === "glass" && props.glass === "punch-bowl") return t("scene.punch");
    return t("scene." + item);
}
function activate(event: MouseEvent, item: SceneItem) {
    if (!props.readonly && !event.detail) emit("pick", item);
}
function amount(item: SceneItem) {
    if (!frame.value || !isVessel(item)) return "";
    const ml = frame.value.vessels[item].ml;
    return ml > 0 ? Number(ml.toFixed(1)) + " ml" : "";
}
function gauge(ml: number) {
    // This is a volume meter. Keep the four labels evenly spaced even when
    // the projected cone is short. The liquid itself still follows its shape.
    return 100 * clamp(ml / props.vessels.jigger.capacity) + "%";
}
function gaugeStyle(a: Anchor) {
    return { left: a.x + a.radius + 6 + "px", top: a.mouth + "px", height: Math.max(58, (a.y - a.mouth) * 0.55) + "px" };
}

async function snapshot(): Promise<Blob | null> {
    await nextTick();
    const current = frame.value;
    if (!props.finished || !current || !bench.value) return null;
    try {
        const image = await photograph(props, current, controls.value, view.value);
        return bench.value && props.finished ? image : null;
    } catch {
        // Saving a recipe remains available if the browser denies canvas export.
        return null;
    }
}
defineExpose({ snapshot, displayed: computed(() => frame.value?.vessels) });

onMounted(() => {
    reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    observer = new ResizeObserver((entries) => {
        w.value = entries[0]!.contentRect.width;
        h.value = entries[0]!.contentRect.height;
        schedule();
    });
    observer.observe(bench.value!);
    visibility = new IntersectionObserver((entries) => {
        visible = entries[0]!.isIntersecting;
        if (visible) schedule();
        else end();
    });
    visibility.observe(bench.value!);
    window.addEventListener("blur", blur);
});
onBeforeUnmount(() => {
    end();
    cancelAnimationFrame(pending);
    observer?.disconnect();
    visibility?.disconnect();
    player.dispose();
    window.removeEventListener("blur", blur);
});
</script>

<template>
    <div
        ref="bench"
        class="bar-scene"
        :class="{ 'is-hover': controls.hover, 'is-dragging': controls.drag }"
        :data-mode="active"
        :data-readonly="props.readonly"
        tabindex="0"
        role="group"
        :aria-label="instructions"
        :title="props.readonly ? instructions : undefined"
        @pointerdown="begin"
        @pointermove="move"
        @pointerup="end"
        @pointercancel="end"
        @lostpointercapture="end"
        @pointerleave="leave"
        @keydown.left.prevent="orbit(-0.09, 0)"
        @keydown.right.prevent="orbit(0.09, 0)"
        @keydown.up.prevent="orbit(0, 0.085)"
        @keydown.down.prevent="orbit(0, -0.085)"
        @keydown.esc.prevent="blur"
        @keydown.home.prevent="orbit(-controls.yaw, -controls.elevation)"
    >
        <div ref="host" class="bar-scene__host"></div>
        <div v-if="active === 'loading'" class="bar-scene__load" role="status">{{ t("scene.loading") }}</div>
        <SimpleStage v-if="active === 'simple' && frame" :frame="frame" :controls="controls" :anchors="anchors" :width="w" :height="h" />
        <template v-if="active === '3d' && frame && props.view !== 'top' && (frame.destination === 'jigger' || target === 'jigger') && frame.source !== 'jigger'">
            <template v-for="a in anchors" :key="'level' + a.item">
                <div
                    v-if="a.item === 'jigger'"
                    class="bar-scene__gauge"
                    :style="gaugeStyle(a)"
                    role="meter"
                    :aria-label="t('scene.jigger')"
                    :aria-valuenow="frame.vessels.jigger.ml"
                    aria-valuemin="0"
                    :aria-valuemax="frame.vessels.jigger.capacity"
                >
                    <span :style="{ height: gauge(frame.vessels.jigger.ml), backgroundColor: frame.vessels.jigger.color }"></span>
                    <i v-for="dose in [15, 30, 45, 60]" :key="dose" :style="{ bottom: gauge(dose) }">{{ dose }}</i>
                </div>
            </template>
        </template>
        <component
            v-for="a in markers"
            :key="a.item"
            :is="props.readonly ? 'span' : 'button'"
            :type="props.readonly ? undefined : 'button'"
            :data-item="a.item"
            :aria-label="caption(a.item)"
            :title="props.readonly ? caption(a.item) : caption(a.item) + ' · ' + (a.item === 'bottle' ? t('scene.pour') : t('scene.drop'))"
            class="bar-scene__marker"
            :class="{ 'is-on': a.item === (controls.drag?.over ?? target), 'is-muted': frame?.active && !amount(a.item) }"
            :style="{ left: a.x + 'px', top: a.y + 'px' }"
            @click="activate($event, a.item)"
        >
            <span>{{ caption(a.item) }}</span>
            <b v-if="amount(a.item)">{{ amount(a.item) }}</b>
        </component>
    </div>
</template>

<style scoped>
.bar-scene {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    display: block;
    width: 100%;
    height: 100%;
    min-height: 295px;
    background: radial-gradient(ellipse at 50% 70%, #493327, #1a1513);
    color: #fbf0df;
    user-select: none;
    touch-action: none;
    outline-offset: -3px;
    cursor: move;
    container-type: inline-size;
}
.bar-scene__host {
    position: absolute;
    inset: 0;
    pointer-events: none;
}
.bar-scene.is-hover {
    cursor: grab;
}
.bar-scene.is-dragging,
.bar-scene.is-dragging button {
    cursor: grabbing;
}
.bar-scene[data-readonly="true"] .bar-scene__marker,
.bar-scene[data-mode="simple"] {
    cursor: default;
}
.bar-scene[data-readonly="true"][data-mode="simple"] {
    touch-action: pan-y;
}
.bar-scene__load {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    font-size: 14px;
}
.bar-scene__marker {
    display: flex;
    box-sizing: border-box;
    align-items: center;
    justify-content: center;
    gap: 5px;
    appearance: none;
    position: absolute;
    transform: translate(-50%, 4px);
    padding: 4px 8px;
    min-height: 25px;
    font-family: inherit;
    font-size: 12px;
    line-height: 1.3;
    letter-spacing: 0.018em;
    cursor: grab;
    white-space: nowrap;
    max-width: 21%;
    text-shadow: 0 1px 2px #0008;
    color: #f7e9d2;
    box-shadow: 0 2px 8px #120e0a1f;
    background: #191512bf;
    border: 1px solid #f7dba831;
    border-radius: 5px;
    transition:
        color 0.15s,
        opacity 0.15s,
        border-color 0.15s;
}
.bar-scene__marker span {
    display: block;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
}
.bar-scene__marker b {
    font-weight: 600;
    color: #ffe1ac;
    font-variant-numeric: tabular-nums;
}
.bar-scene__marker.is-muted:not(.is-on, :focus-visible, :hover) {
    opacity: 0;
    pointer-events: none;
}
.bar-scene__gauge {
    position: absolute;
    pointer-events: none;
    width: 6px;
    border: 1px solid #fcf2d796;
    background: #0c0804bd;
    border-radius: 2px;
}
.bar-scene__gauge span {
    display: block;
    position: absolute;
    width: 100%;
    bottom: 0;
    left: 0;
    box-shadow: 0 -1px #fff;
}
.bar-scene__gauge i {
    position: absolute;
    display: flex;
    align-items: center;
    left: 100%;
    transform: translateY(50%);
    font: 600 11px/1 system-ui;
    font-variant-numeric: tabular-nums;
    color: white;
    text-shadow: 0 1px 2px #080400;
}
.bar-scene__gauge i::before {
    content: "";
    display: block;
    background: #fff9;
    width: 4px;
    height: 1px;
    margin-right: 3px;
}
.bar-scene__marker:is(.is-on, :focus-visible, :hover) {
    border-color: #e1b565;
    color: #ffdea3;
    background: #291d13ec;
    opacity: 1;
}
@container (max-width:590px) {
    .bar-scene__gauge {
        display: none;
    }
    .bar-scene__marker {
        font-size: 11px;
        padding: 4px;
        gap: 3px;
        letter-spacing: 0;
        max-width: calc(min(16%, 75px) - 2px);
    }
    .bar-scene__marker:has(b) {
        padding-inline: 1px;
    }
    .bar-scene__marker b {
        font: 600 11px/1.2 system-ui, sans-serif;
        font-variant-numeric: tabular-nums;
        word-spacing: -0.1em;
    }
    .bar-scene__marker:has(b) span {
        display: none;
    }
}
@container (max-width:330px) {
    .bar-scene__marker b {
        font-size: 10px;
    }
}
</style>
