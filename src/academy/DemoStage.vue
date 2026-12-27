<script setup lang="ts">
import { usePracticeLanguage } from "@/composables/usePracticeLanguage";
import { computed, defineAsyncComponent, ref, shallowRef, watch } from "vue";
import { useTimeoutFn } from "@vueuse/core";
import { useBarLanguage, type Technique } from "@/composables/useBarLanguage";
import { bottle, type Formula } from "@/simulation/core/recipe";
import { cueFor, viewAll } from "@/simulation/core/engine";
import { fittedGlass, replay, jobFor } from "@/simulation/core/plan";
import type { Cue, SceneProps } from "@/simulation/rendering/types";
import { demonstrationRange } from "./demonstration";

const BarScene = defineAsyncComponent(() => import("@/simulation/rendering/BarScene.vue"));
const props = defineProps<{ recipe: Formula; skill?: Technique }>();
const { notices } = usePracticeLanguage();
const { zh, t, name, text } = useBarLanguage();
const stock = computed(() => new Map(props.recipe.ingredients!.map((row) => [row.ingredient.id, row.ingredient])));
const vessel = computed(() => fittedGlass(props.recipe, stock.value));
const steps = computed(() => props.recipe.steps);
const range = computed(() => demonstrationRange(props.recipe, props.skill));
const index = ref(0);
const view = ref<SceneProps["view"]>("front");
const after = ref(false);
const end = ref(-1);
const playing = computed(() => end.value >= 0);
const cue = shallowRef<Cue>();
const job = computed(() => jobFor(props.recipe, index.value));
const current = computed(() => steps.value[index.value]!);
const frames = computed(() => replay(props.recipe, stock.value, vessel.value.capacity, index.value + Number(after.value)));
const scene = computed(() => viewAll(frames.value.bench, stock.value));
const material = computed(() => (job.value.part ? stock.value.get(job.value.part.id) : undefined));
const press = computed(() => props.skill === "prep" && range.value[0] === index.value);
let serial = 0;
const ready = ref(false);
const { start, stop } = useTimeoutFn(
    () => {
        cue.value = cueFor(job.value, ++serial);
        after.value = true;
    },
    320,
    { immediate: false },
);

function rewind(i: number) {
    stop();
    cue.value = undefined;
    after.value = false;
    end.value = -1;
    index.value = i;
}
function play(from: number, to = from) {
    rewind(from);
    end.value = to;
    start();
}
function done(id: number) {
    if (cue.value?.id !== id) return;
    cue.value = undefined;
    if (index.value < end.value) {
        index.value++;
        after.value = false;
        start();
    } else end.value = -1;
}
function pause() {
    if (!cue.value) stop();
    end.value = -1;
}
watch(
    () => [props.recipe.id, props.skill],
    () => rewind(Math.max(0, range.value[0])),
    { immediate: true },
);
</script>
<template>
    <div class="demo" v-if="steps.length && range[0] >= 0">
        <div class="screen">
            <BarScene
                readonly
                :target="job.to"
                :tool="press ? 'press' : job.tool"
                :glass="vessel.model"
                :garnish="job.garnish"
                :ice="job.ice"
                :vessels="scene"
                :cue="cue"
                :volume="0"
                :view="view"
                :bottle="material ? bottle(material, name(material)) : undefined"
                :finished="frames.bench.finished"
                @done="done"
                @mode="ready = true"
            />
            <div class="lenses">
                <button v-for="id in ['front', 'top', 'close'] as const" :key="id" type="button" :aria-pressed="id === view" @click="view = id">{{ t("bench.view." + id) }}</button>
            </div>
        </div>
        <div class="controls stack-sm">
            <div class="spread">
                <RouterLink :to="{ name: 'cocktails.show', params: { id: recipe.slug } }" class="text-btn">{{ name(recipe) }} ↗</RouterLink>
                <small>{{ t("learn.inlineVideo") }} · {{ index + 1 }} / {{ steps.length }}</small>
            </div>
            <div class="row">
                <select :value="index" :aria-label="t('school.step')" :disabled="playing || !!cue" @change="rewind(Number(($event.target as HTMLSelectElement).value))">
                    <option v-for="(step, i) in steps" :value="i" :key="i">{{ i + 1 }} · {{ t("bench.action." + step.action) }} · {{ t("bench.vessel." + step.target) }}</option>
                </select>
                <button type="button" class="cta" data-testid="show-action" :disabled="!ready || playing || !!cue" @click="play(index, index === range[0] ? range[1] : index)">
                    {{ t(after ? "school.replay" : "school.preview") }}
                </button>
                <button v-if="playing" type="button" class="control" @click="pause">{{ t("school.stop") }}</button>
                <button
                    v-else
                    type="button"
                    class="control"
                    data-testid="play-through"
                    :disabled="!ready || !!cue"
                    @click="play(index + Number(after) < steps.length ? index + Number(after) : 0, steps.length - 1)"
                >
                    {{ t("school.all") }}
                </button>
                <button v-if="skill && index !== range[0]" type="button" class="text-btn" :disabled="playing || !!cue" @click="rewind(range[0])">
                    {{ t("school.backSkill") }}
                </button>
            </div>
            <p aria-live="polite" class="explanation">
                {{ zh ? current.description_zh : t("bench.action." + job.action) + " · " + (material ? name(material) + " " : "") + "→ " + t("bench.vessel." + job.to) }}
            </p>
            <small v-if="press">{{ t("school.prep") }}</small>
            <RouterLink
                v-if="!frames.issues.length && index < steps.length - 1"
                class="text-btn"
                data-testid="practice-action"
                :to="{ name: 'studio', query: { mode: 'guide', recipe: recipe.id, step: index + 1 } }"
                >{{ t("school.practiceHere", { n: index + 1 }) }} →</RouterLink
            >
            <p class="warn" v-if="frames.issues.length">{{ t("learn.errorStep", { n: frames.issues[0]!.index + 1 }) }}</p>
        </div>
    </div>
    <div v-else class="callout stack-sm" data-testid="reference-steps">
        <strong>{{ name(recipe) }}</strong>
        <p>{{ t("school.noStep") }}</p>
        <p class="source-steps">{{ text(recipe, "instructions") }}</p>
        <small v-for="note in notices(recipe)" :key="note">{{ note }}</small>
    </div>
</template>
<style scoped>
.source-steps {
    white-space: pre-line;
    line-height: 1.9;
}
.demo {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    min-width: 0;
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: 9px;
}
.screen {
    position: relative;
    min-height: 330px;
    height: clamp(350px, 31vw, 493px);
    background: #201b18;
}
.lenses {
    position: absolute;
    top: 12px;
    right: 14px;
    display: flex;
    border-radius: 5px;
    overflow: hidden;
}
.lenses button {
    appearance: none;
    border: 0;
    background: #110c099c;
    color: #f1eae2;
    padding: 0.32rem 0.6rem;
    font-size: 0.81rem;
}
.lenses button[aria-pressed="true"] {
    color: #ffe2a4;
    background: #55422e;
}
.controls {
    padding: 0.8rem 1rem;
}
.explanation {
    font-size: 0.95rem;
}
.controls select {
    flex: 1;
    min-width: 145px;
}
@media (max-width: 700px) {
    .screen {
        height: clamp(265px, 68vw, 350px);
        min-height: 0;
    }
    .controls {
        padding: 0.7rem;
    }
    .controls .row {
        gap: 0.42rem;
    }
    .controls select {
        flex-basis: 100%;
    }
}
</style>
