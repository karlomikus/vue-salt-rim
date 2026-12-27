<script setup lang="ts">
import { computed, useId } from "vue";
import SimpleGarnish from "@/simulation/rendering/SimpleGarnish.vue";
import SimpleIce from "@/simulation/rendering/SimpleIce.vue";
import { isVessel, activeTool, squeeze, usingPress, type Controls, type Anchor } from "@/simulation/rendering/interaction";
import { cutaway, silhouette } from "@/simulation/rendering/schematic";
import { level, profiles } from "@/simulation/rendering/profiles";
import { tiltedLevel } from "@/simulation/rendering/gravity";
import { focus, overhead, scaleFor } from "@/simulation/rendering/simple";
import { type Frame, pouring, pourPose, ramp, mixColor } from "@/simulation/rendering/motion";
import type { GarnishId, VesselId } from "@/simulation/rendering/types";
const props = defineProps<{ frame: Frame; controls: Controls; anchors: Anchor[]; width: number; height: number }>();
const prefix = "diagram-" + useId();
const scale = computed(() => scaleFor(props.width, props.height));
const tray = computed(() => props.anchors.find((a) => a.item === "ice"));
const target = computed(() => props.anchors.find((a) => a.item === (focus(props.frame) ?? props.frame.destination))!);
const tool = computed(() => cutaway(activeTool(props.frame)));
const source = computed(() => props.anchors.find((a) => a.item === props.frame.source));
const action = computed(() => props.frame.cue?.action);
const pressing = computed(() => usingPress(props.frame));
const aerial = computed(() => overhead(props.frame));
const flowingColor = computed(() => (props.frame.source === "bottle" ? props.frame.bottle?.color : props.frame.vessels[props.frame.source].color));
function tilt(a: Anchor) {
    const f = props.frame;
    const angle = pourPose(f.source);
    return f.lifted * (a.x < target.value.x ? angle : -angle);
}
function magnification(a: Anchor) {
    if (isVessel(a.item)) return a.radius / profiles[shape(a.item)].at(-1)![1];
    return scale.value;
}

function toolPose() {
    const { now, lifted } = props.frame;
    const s = scale.value,
        t = target.value;
    const h = profiles[shape(props.frame.destination)][0]![0] * magnification(t);
    const stirring = action.value === "stir";
    const depth = stirring ? 0.12 : Math.abs(Math.sin(now * 0.01)) * 2.14;
    const angle = stirring ? 14 * Math.sin(now * 0.011) : 5;
    if (stirring || action.value === "muddle") {
        const rot = angle * lifted;
        return "translate(" + (t.x + Math.sin(now * 0.01) * s * 0.58) + " " + (t.y - h - (depth + 1.8 - lifted) * s) + ") rotate(" + rot + ") scale(" + s * 0.68 + ")";
    }
    if (action.value === "strain" || action.value === "doubleStrain" || action.value === "layer") {
        return "translate(" + (t.x - s * 3.5) + " " + (t.mouth - 2.2 * s) + ") rotate(79) scale(" + s * 0.51 + ")";
    }
    return "translate(-10 -2.5) rotate(90) scale(.75)";
}
function activeToolLocation() {
    return pressing.value || (["stir", "muddle", "strain", "doubleStrain", "layer"].includes(action.value ?? "") && !props.controls.drag);
}
function transform(a: Anchor) {
    const { frame: f, controls: c } = props;
    if (a.item === "tool" && activeToolLocation()) return "";
    let x = a.x,
        y = a.y,
        rot = 0;
    let zoom = magnification(a);
    let pivot = a.mouth - a.y;
    if (f.cue && pouring.has(f.cue.action) && a.item === f.source && !pressing.value) {
        rot = tilt(a);
        const reach = (target.value.mouth - scale.value * 4.1) / ((a.y - a.mouth) * Math.max(0.01, -Math.cos((rot * Math.PI) / 180)) + a.radius);
        const fit = 1 + f.lifted * (Math.max(0.31, Math.min(0.82, reach * 0.82)) - 1);
        x += (target.value.x - x) * f.lifted;
        y += (target.value.mouth + (a.y - a.mouth) * fit - scale.value * 4.1 - a.y) * f.lifted;
        zoom *= fit;
        pivot *= fit;
    } else if (a.item === f.destination && (f.cue?.action === "shake" || f.cue?.action === "dryShake")) {
        x += Math.sin(f.now * 0.023) * f.lifted * scale.value * 4;
        y -= f.lifted * scale.value * 5;
        rot = 37 * f.lifted;
    } else if (a.item === f.destination && f.cue?.action === "blend") {
        x += Math.sin(f.now * 0.069) * scale.value * f.lifted * 0.24;
    } else if ((a.item === "ice" && action.value === "ice") || (a.item === "garnish" && (action.value === "garnish" || action.value === "express"))) {
        const travel = ramp(f.progress, 0, 0.47) * (1 - ramp(f.progress, 0.55, 0.99));
        x += (target.value.x - x) * travel;
        y += (target.value.mouth - scale.value - y) * travel - Math.sin(travel * Math.PI) * scale.value * 4;
        rot = 23 * travel;
    } else if (c.drag?.item === a.item && !f.cue?.live) {
        x = c.drag.x;
        y = c.drag.y + (a.y - a.mouth) * 0.5;
    }
    if (aerial.value && (isVessel(a.item) || a.item === "bottle")) y -= a.radius;
    return "translate(" + x + " " + y + ") rotate(" + rot + " 0 " + pivot + ") scale(" + zoom + ")";
}
function shape(id: VesselId) {
    return id === "glass" ? props.frame.glass : id;
}
function layers(id: VesselId) {
    const state = props.frame.vessels[id],
        p = profiles[shape(id)];
    if (!state.ml) return [];
    let total = 0;
    const amount = Math.min(1, (state.ml + (state.iceMl ?? 0)) / state.capacity);
    const angle = source.value?.item === id && action.value && pouring.has(action.value) ? tilt(source.value) : 0;
    const n = { x: -Math.sin((angle * Math.PI) / 180), y: Math.cos((angle * Math.PI) / 180), z: 0 };
    const planeAt = (ml: number) => tiltedLevel(p, n, (ml / state.ml) * amount);
    const portions = state.layers?.length ? state.layers : [state];
    return portions.map((layer, i) => {
        const bottom = planeAt(total);
        total += layer.ml;
        const top = planeAt(total);
        const height = top - bottom;
        const edge = Math.min(0.15, 0.13 / height);
        const above = portions[i + 1]?.color;
        const below = portions[i - 1]?.color;
        const tint = layer.color;
        const syrup = state.gradient;
        const stops = syrup
            ? [
                  { at: 0, color: syrup.top },
                  { at: Math.max(0, 0.56 - syrup.fraction * 2.7), color: syrup.top },
                  { at: Math.max(0, 0.75 - syrup.fraction), color: tint },
                  { at: 1, color: mixColor(tint, syrup.bottom, Math.min(1, syrup.fraction / 0.055)) },
              ]
            : [
                  { at: 0, color: above ? mixColor(tint, above, 0.33) : mixColor(tint, "#fff6d8", 0.2) },
                  { at: edge, color: tint },
                  { at: 1 - edge, color: mixColor(tint, "#1b0c06", 0.14) },
                  { at: 1, color: below ? mixColor(tint, below, 0.33) : tint },
              ];
        return { top, height, stops, id: prefix + id + i, density: 0.14 + (layer.opacity ?? 0.62) * 0.86, transform: "rotate(" + -angle + ")" };
    });
}
function surface(id: VesselId) {
    const v = props.frame.vessels[id];
    return level(profiles[shape(id)], (v.ml + (v.iceMl ?? 0)) / v.capacity);
}
function edge(id: VesselId) {
    return profiles[shape(id)].at(-1)!;
}

function fruitPosition(id: VesselId, index: number, fruit: GarnishId) {
    const [top, radius] = edge(id);
    const accent = fruit === "powder" || fruit === "bitters";
    const inside = accent || fruit === "cherry" || fruit === "olive";
    if (aerial.value) {
        const r = inside ? 0 : radius;
        return "translate(" + r * Math.cos(index * 2.45) + " " + r * Math.sin(index * 2.45) + ") scale(.85)";
    }
    if (accent) return "translate(0 " + (-surface(id) - 0.1) + ")";
    if (inside) return "translate(0 " + (-top - 0.1) + ")";
    if (fruit === "rosemary") return "translate(" + (index % 2 ? -1 : 1) * radius * 0.59 + " " + (-top + 1.15) + ") rotate(" + (index % 2 ? -23 : 23) + ")";
    return "translate(" + (index % 2 ? -1 : 1) * radius * 0.82 + " " + (-top - 0.59 - index * 0.34) + ")";
}
</script>
<template>
    <svg width="100%" height="100%" :viewBox="'0 0 ' + width + ' ' + height" aria-hidden="true" class="bench-plan">
        <defs>
            <pattern :id="prefix + 'slush'" width=".78" height=".62" patternUnits="userSpaceOnUse" stroke="none" fill="#fff" fill-opacity=".61">
                <circle cx=".17" cy=".16" r=".09" />
                <circle cx=".47" cy=".44" r=".13" />
            </pattern>
            <linearGradient :id="prefix + 'crystal'">
                <stop stop-color="#a6c4c7" stop-opacity=".46" />
                <stop offset=".45" stop-color="#ffffff" stop-opacity=".1" />
                <stop offset="1" stop-color="#aed6d7" stop-opacity=".31" />
            </linearGradient>
        </defs>
        <path v-if="!focus(frame)" :d="'M0 ' + height * 0.66 + 'H' + width + 'M0 ' + height * 0.89 + 'H' + width" stroke="#d9c5a3" stroke-opacity=".22" />
        <path
            v-if="tray"
            d="M-5,-2L-4,0H4L5,-2Z"
            :transform="'translate(' + tray.x + ' ' + tray.y + ') scale(' + scale + ')'"
            stroke="#d9e4dd"
            stroke-width=".19"
            fill="#c6f3ff99"
        />
        <g v-for="a of anchors" :key="a.item" :transform="transform(a)" stroke-width=".19" stroke="#d9e4dd" fill="none" stroke-linejoin="round">
            <g v-if="aerial && isVessel(a.item)">
                <circle :r="edge(a.item)[1]" :fill="'url(#' + prefix + 'crystal)'" :stroke="frame.target === a.item ? '#fbc362' : '#c4e4e4'" />
                <circle
                    v-if="frame.vessels[a.item].ml"
                    :r="edge(a.item)[1] - 0.24"
                    :fill="frame.vessels[a.item].gradient?.top ?? frame.vessels[a.item].layers?.at(-1)?.color ?? frame.vessels[a.item].color"
                    opacity=".74"
                />
                <SimpleIce v-if="frame.vessels[a.item].iceMl" :vessel="frame.vessels[a.item]" :profile="profiles[shape(a.item)]" aerial />
                <circle v-if="frame.vessels[a.item].slushMl && frame.vessels[a.item].ml" :r="edge(a.item)[1] - 0.24" :fill="'url(#' + prefix + 'slush)'" stroke="none" />
                <circle
                    v-if="frame.vessels[a.item].rim"
                    :r="edge(a.item)[1]"
                    pathLength="1"
                    :stroke-dasharray="(frame.vessels[a.item].rimFraction ?? 1) + ' 1'"
                    stroke="#fffbe3"
                    stroke-width=".51"
                />
                <SimpleGarnish v-for="(fruit, j) in frame.vessels[a.item].garnish" :key="j" :id="fruit" :transform="fruitPosition(a.item, j, fruit)" />
            </g>
            <template v-else-if="isVessel(a.item)">
                <clipPath :id="prefix + a.item"><path :d="silhouette(shape(a.item))" /></clipPath>
                <path :d="cutaway(shape(a.item)).d" :fill="'url(#' + prefix + 'crystal)'" :stroke="!frame.finished && frame.target === a.item ? '#fbc362' : '#c4e4e4'" />
                <g :clip-path="'url(#' + prefix + a.item + ')'" stroke="none">
                    <g v-for="part in layers(a.item)" :key="part.id">
                        <defs>
                            <linearGradient :id="part.id" x1="0" x2="0" y1="0" y2="1">
                                <stop v-for="(stop, i) in part.stops" :key="i" :offset="stop.at" :stop-color="stop.color" />
                            </linearGradient>
                        </defs>
                        <rect :y="-part.top" x="-32" width="64" :height="part.height" :fill="'url(#' + part.id + ')'" :opacity="part.density" :transform="part.transform" />
                    </g>
                    <rect
                        v-if="frame.vessels[a.item].slushMl && frame.vessels[a.item].ml"
                        :y="-surface(a.item)"
                        x="-16"
                        width="32"
                        :height="surface(a.item)"
                        :fill="'url(#' + prefix + 'slush)'"
                    />
                    <rect v-if="frame.vessels[a.item].foam" :y="-surface(a.item)" x="-16" width="32" :height="frame.vessels[a.item].foam" fill="#fcf4da" />
                    <SimpleIce v-if="frame.vessels[a.item].iceMl" :vessel="frame.vessels[a.item]" :profile="profiles[shape(a.item)]" />
                    <g v-if="frame.vessels[a.item].bubbles">
                        <circle v-for="i in 16" :key="i" :cx="2 * Math.sin(i)" :cy="-surface(a.item) * ((i * 0.617 + frame.now * 0.0005) % 1)" r=".13" fill="#fff" />
                    </g>
                    <circle
                        v-for="(solid, i) in frame.vessels[a.item].solids"
                        :key="solid.name + i"
                        :cx="Math.cos(i * 2.4)"
                        :cy="-surface(a.item) - 1.1"
                        :r="frame.vessels[a.item].crushed ? 0.34 : 0.84"
                        :fill="solid.color"
                    />
                    <g v-if="frame.vessels[a.item].chilled">
                        <circle
                            v-for="i in 91"
                            :key="i"
                            :cx="edge(a.item)[1] * Math.sin(i * 23)"
                            :cy="-edge(a.item)[0] * ((i * 0.61803) % 1)"
                            r=".082"
                            fill="#daf1ff"
                            opacity=".68"
                        />
                    </g>
                    <g v-if="frame.destination === a.item && (action === 'stir' || action === 'blend')" opacity=".62" stroke="#fff" fill="none">
                        <ellipse
                            v-for="n in 4"
                            :key="n"
                            :cx="0.53 * Math.sin(frame.now * 0.013 + n)"
                            :cy="n * 0.88 - surface(a.item)"
                            :rx="3.88 - 0.71 * n"
                            ry=".38"
                            stroke-dasharray="1.55 .91"
                            :stroke-dashoffset="frame.now * 0.006"
                        />
                    </g>
                </g>
                <path
                    v-if="frame.vessels[a.item].rim"
                    :d="'M-' + edge(a.item)[1] + ' ' + -edge(a.item)[0] + 'h' + 2 * edge(a.item)[1] * (frame.vessels[a.item].rimFraction ?? 1)"
                    :stroke="frame.vessels[a.item].rim === 'sugar' ? '#f1cb90' : '#fff5da'"
                    stroke-width=".56"
                    stroke-dasharray=".37 .08"
                />
                <SimpleGarnish v-for="(fruit, j) in frame.vessels[a.item].garnish" :key="j" :id="fruit" :transform="fruitPosition(a.item, j, fruit)" />
                <path v-if="a.item === 'shaker' && (action === 'shake' || action === 'dryShake')" d="M-4.5,-17.4L-2.64,-26H2.64L4.5,-17.4Z" fill="#b5cac6a1" />
            </template>
            <g v-else-if="a.item === 'bottle' && aerial">
                <circle r="4" :fill="frame.bottle?.color ?? 'none'" fill-opacity=".59" />
                <circle r="1.56" fill="#332827" stroke="#ecb66f" />
            </g>
            <g v-else-if="a.item === 'bottle'">
                <path d="M-1.5,-24H1.5V-18Q4,-16 4,-14V-1Q4,0 3,0H-3Q-4,0 -4,-1V-14Q-4,-16 -1.5,-18Z" :fill="frame.bottle?.color ?? 'none'" fill-opacity=".59" />
                <rect x="-3.81" y="-12" width="7.62" height="8.3" fill="#efe0c2" rx=".17" />
                <path d="M-2,-23H2M-2,-22H2M-2,-7H2M-2,-6H2" stroke="#865e2e" />
                <circle cy="-9.6" r="1.16" stroke="#865e2e" />
            </g>
            <g v-else-if="a.item === 'ice'" fill="#c6f3ff99" :opacity="action === 'ice' && frame.progress >= 0.5 ? 0 : 1">
                <circle v-if="frame.ice === 'sphere'" cy="-3.17" r="2.52" />
                <g v-else-if="frame.ice === 'block'">
                    <rect x="-2.08" y="-4.88" width="4" height="4" rx=".24" />
                    <path d="M-2,-4.75L-1.4,-5.36H2.48V-1.5L1.89,-.92M1.91,-4.78L2.42,-5.33" fill="#efffff55" />
                    <path d="M-1.55,-2.5V-4.32H-.18" fill="none" stroke="#fff" />
                </g>
                <g v-else-if="frame.ice === 'crushed'"><rect v-for="i in 14" :key="i" :x="Math.sin(i) * 3.3" :y="-2 - (i % 3)" width=".94" height=".95" rx=".11" /></g>
                <g v-else>
                    <rect x="-3" y="-4" width="3" height="3" rx=".32" transform="rotate(-16)" />
                    <rect x="1" y="-3.5" width="3" height="3" rx=".32" transform="rotate(-10)" />
                </g>
            </g>
            <g v-else-if="a.item === 'garnish'">
                <SimpleGarnish :id="frame.garnish ?? 'lime'" transform="translate(0 -2.7)" />
            </g>
            <g
                v-else-if="pressing"
                :transform="'translate(' + target.x + ' ' + (target.mouth - 6.7 * scale) + ') scale(' + (target.x > width * 0.56 ? -scale : scale) + ' ' + scale + ')'"
            >
                <path d="M-3.4,0Q0,5.1 3.4,0H15V-.7H3.4" fill="#b18326" />
                <ellipse rx="2.67" :ry="1.43 - squeeze(frame) * 0.94" :fill="flowingColor" />
                <g :transform="'rotate(' + (-24 + 19 * squeeze(frame)) + ' -3.4 0)'">
                    <path d="M-3.4,-.3H15V-1H-3.4Z M-3,-.3Q0,3.7 3,-.3Z" fill="#f2cd6e" />
                </g>
            </g>
            <g v-else :transform="toolPose()">
                <path :d="tool.d" :transform="tool.transform" fill="#aac7c65a" />
                <path v-if="action === 'doubleStrain'" :d="cutaway('fine').d" transform="translate(0 6) scale(.81 -.81)" fill="#aac7c642" />
            </g>
        </g>
        <line
            v-if="frame.flowing && target && source"
            :x1="target.x"
            :y1="target.mouth - scale * 4.2"
            :x2="target.x"
            :y2="target.y - magnification(target) * surface(frame.destination)"
            :stroke="flowingColor ?? '#ffdfbd'"
            :stroke-width="scale * 0.32 * frame.flowing"
        />
    </svg>
</template>
<style scoped>
.bench-plan {
    display: block;
    position: absolute;
    inset: 0;
    background: radial-gradient(ellipse at 50% 65%, #403329, #191918);
    pointer-events: none;
}
</style>
