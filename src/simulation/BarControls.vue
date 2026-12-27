<script setup lang="ts">
import { computed, inject, ref } from "vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { iceTypes } from "./core/ice";
import { dispensing, garnishes, mixing, pourMlPerSecond, vessels, type Job } from "./core/engine";
import { toolOf } from "./core/plan";
import type { Action, ToolId, VesselId } from "./rendering/types";
import { counterKey } from "./useCounter";
import HoldButton from "./HoldButton.vue";
import terms from "@catalog/terms.json";

const bar = inject(counterKey)!;
const { t, name, term, itemName } = useBarLanguage();
const phase = ref<"pourTool" | "mixTools" | "iceAndMore">("pourTool");
const operation = ref<Action>("shake");
const defaultTools: Partial<Record<Action, ToolId>> = {
    shake: "boston",
    dryShake: "boston",
    stir: "spoon",
    muddle: "muddler",
    blend: "blender",
    layer: "spoon",
    strain: "hawthorne",
    doubleStrain: "fine",
    ice: "tongs",
    express: "peeler",
    garnish: "tweezers",
    measure: "jigger",
};
const units = [...new Set(["ml", "oz", "cl", "dash", "drops", "leaves", "whole", ...Object.keys(terms.units)])];
const currentTool = (action: Action): ToolId | undefined => {
    const tool = bar.tool;
    if (["shake", "dryShake"].includes(action) && ["boston", "french", "cobbler"].includes(tool)) return tool;
    if (["measure", "pour", "top"].includes(action) && tool === "press" && bar.currentBottle?.kind === "juice") return "press";
    if (action === "strain" && tool === "julep") return tool;
    if (action === "ice" && tool === "scoop") return tool;
    if (action === "garnish" && tool === "pick") return tool;
    return defaultTools[action];
};
function getTarget(action: Action): VesselId {
    if (["shake", "dryShake"].includes(action)) return "shaker";
    if (action === "blend") return "blender";
    if (action === "measure") return "jigger";
    if (["rim", "garnish", "express", "finish", "chill"].includes(action)) return "glass";
    return bar.target;
}
function perform(action: Action) {
    bar.manual(action, getTarget(action), undefined, currentTool(action));
}
function setOperation(action: Action) {
    operation.value = action;
    bar.tool = currentTool(action)!;
    bar.target = getTarget(action);
    if (bar.target === "jigger") bar.target = action === "stir" ? "mixing" : "glass";
}
const holdJob = computed<Job>(() => ({ action: operation.value, to: getTarget(operation.value), tool: currentTool(operation.value) }));
function selectTool(id: ToolId) {
    if (["boston", "french", "cobbler", "blender", "muddler", "spoon"].includes(id)) {
        phase.value = "mixTools";
        setOperation(id === "blender" ? "blend" : id === "muddler" ? "muddle" : id === "spoon" ? "stir" : "shake");
    } else if (["tongs", "scoop", "peeler", "tweezers", "pick"].includes(id)) phase.value = "iceAndMore";
    else phase.value = "pourTool";
}
defineExpose({ selectTool });
</script>

<template>
    <div v-if="bar.guided && bar.expected" class="guided-actions stack-sm">
        <div v-if="dispensing.includes(bar.expected.action) && bar.expected.part?.ml" class="row">
            <span class="stretch">{{ t("bench.speed") }} {{ pourMlPerSecond }} ml/s</span>
            <HoldButton :disabled="bar.busy && !bar.live" @start="bar.hold(bar.expected!)" @stop="bar.stop">{{ t("bench.pour") }}</HoldButton>
        </div>
        <div class="row">
            <button type="button" class="control" :disabled="bar.busy" data-testid="demo-step" @click="bar.demo">{{ t("bench.play") }}</button>
            <HoldButton v-if="mixing.includes(bar.expected.action)" :disabled="bar.busy && !bar.live" @start="bar.hold(bar.expected!)" @stop="bar.stop">{{
                t("bench.hold", { action: t("bench.action." + bar.expected.action) })
            }}</HoldButton>
            <button type="button" class="cta stretch" data-testid="execute-step" :disabled="bar.busy" @click="bar.execute(bar.expected!)">
                {{ bar.busy ? t("bench.working") : t("bench.action." + bar.expected.action) + " · " + t(bar.expected.action === "finish" ? "bench.finish" : "bench.next") }} →
            </button>
            <button v-if="bar.step?.optional && !bar.frame.partial" class="text-btn" type="button" :disabled="bar.busy" @click="bar.skip">{{ t("bench.skip") }}</button>
        </div>
    </div>
    <div v-else-if="!bar.state.finished" class="manual-actions stack-sm">
        <div class="spread">
            <div class="segment">
                <button v-for="key in ['pourTool', 'mixTools', 'iceAndMore'] as const" :key="key" type="button" :aria-pressed="phase === key" @click="phase = key">
                    {{ t("bench." + key) }}
                </button>
            </div>
            <button type="button" class="cta" :disabled="bar.busy" data-testid="finish" @click="perform('finish')">{{ t("bench.finish") }} →</button>
        </div>
        <fieldset :disabled="bar.busy && !bar.live" class="stack-sm">
            <template v-if="phase === 'pourTool'">
                <div class="row">
                    <span class="ingredient" v-if="bar.selected">{{ name(bar.selected) }}</span>
                    <input v-model.number="bar.amount" class="amount" type="number" :aria-label="t('learn.amount')" step="0.5" min="0.01" data-testid="dose" />
                    <select v-model="bar.units" class="units" :aria-label="t('learn.unit')">
                        <option v-for="unit in units" :key="unit" :value="unit">{{ ["ml", "oz", "cl"].includes(unit) ? unit : term(unit, "units") }}</option>
                    </select>
                    <button type="button" class="control" data-testid="measure" @click="perform('measure')">{{ t("bench.action.measure") }}</button>
                    <button type="button" class="cta" data-testid="pour" @click="perform('pour')">{{ t("bench.quickDose") }}</button>
                    <button type="button" class="control" @click="perform('layer')">{{ t("bench.action.layer") }}</button>
                    <button type="button" class="control" @click="perform('top')">{{ t("bench.action.top") }}</button>
                </div>
                <small v-if="bar.currentBottle?.kind === 'solid'">{{ t("bench.solidHint") }}</small>
                <div v-else class="row">
                    <span class="stretch">{{ t("bench.speed") }} {{ pourMlPerSecond }} ml/s</span>
                    <HoldButton data-testid="hold-pour" @start="bar.pour(bar.target)" @stop="bar.stop">{{ t("bench.pour") }}</HoldButton>
                </div>
            </template>
            <template v-else-if="phase === 'mixTools'">
                <div class="row">
                    <button
                        v-for="action in ['shake', 'dryShake', 'stir', 'muddle', 'blend'] as const"
                        :key="action"
                        class="control"
                        :aria-pressed="operation === action"
                        type="button"
                        @click="setOperation(action)"
                    >
                        {{ t("bench.action." + action) }}
                    </button>
                </div>
                <div class="row">
                    <small>{{ itemName(toolOf(currentTool(operation)!)) }} · {{ t("bench.vessel." + getTarget(operation)) }}</small>
                    <HoldButton @start="bar.hold(holdJob)" @stop="bar.stop">{{ t("bench.hold", { action: t("bench.action." + operation) }) }}</HoldButton>
                    <button class="cta" type="button" @click="perform(operation)">{{ t("bench.work") }}</button>
                </div>
            </template>
            <template v-else>
                <div class="row">
                    <select v-model="bar.ice" :aria-label="t('bench.action.ice')">
                        <option v-for="kind in iceTypes" :key="kind" :value="kind">{{ t("bench.ice." + kind) }}</option>
                    </select>
                    <button type="button" class="cta" @click="perform('ice')">{{ t("bench.action.ice") }}</button>
                    <button type="button" class="control" @click="bar.manual('emptyIce')">{{ t("bench.action.emptyIce") }}</button>
                    <button type="button" class="control" @click="perform('chill')">{{ t("bench.action.chill") }}</button>
                    <select v-model="bar.rim" :aria-label="t('bench.rimType')">
                        <option value="salt">{{ t("bench.salt") }}</option>
                        <option value="sugar">{{ t("bench.sugar") }}</option>
                    </select>
                    <button type="button" class="control" @click="perform('rim')">{{ t("bench.action.rim") }}</button>
                </div>
                <div class="row">
                    <select v-model="bar.garnish" :aria-label="t('bench.action.garnish')">
                        <option v-for="g in garnishes" :key="g" :value="g">{{ t("bench.garnish." + g) }}</option>
                    </select>
                    <button type="button" class="control" @click="perform('express')">{{ t("bench.action.express") }}</button>
                    <button type="button" class="control" @click="perform('garnish')">{{ t("bench.action.garnish") }}</button>
                </div>
            </template>
            <div class="row transfer-row">
                <label
                    >{{ t("bench.source") }}
                    <select v-model="bar.source" data-testid="from">
                        <option v-for="id in vessels" :key="id" :value="id">{{ t("bench.vessel." + id) }}</option>
                    </select>
                </label>
                <label
                    >→
                    <select v-model="bar.target" data-testid="to" :aria-label="t('bench.destination')">
                        <option v-for="id in vessels" :key="id" :value="id">{{ t("bench.vessel." + id) }}</option>
                    </select></label
                >
                <button v-for="a in ['transfer', 'strain', 'doubleStrain'] as const" :key="a" type="button" class="control" :data-testid="a" @click="perform(a)">
                    {{ t("bench.action." + a) }}
                </button>
            </div>
        </fieldset>
    </div>
</template>

<style scoped>
fieldset {
    padding: 0;
    min-width: 0;
    border: 0;
}
.ingredient {
    flex: 1;
    white-space: nowrap;
    text-overflow: ellipsis;
    overflow: hidden;
    min-width: 64px;
    font-size: 0.9rem;
}
.amount {
    width: 5.4rem;
}
.units {
    width: 5rem;
}
.manual-actions .row {
    gap: 0.38rem;
}
.manual-actions .control,
.manual-actions .cta {
    padding: 0.35rem 0.55rem;
    min-height: 35px;
}
.transfer-row {
    padding-top: 0.55rem;
    border-top: 1px solid var(--line);
}
.transfer-row label {
    display: flex;
    align-items: center;
    color: var(--muted);
}
.transfer-row select {
    font-size: 0.87rem;
    padding: 0.34rem 0.25rem;
    min-height: 34px;
}
</style>
