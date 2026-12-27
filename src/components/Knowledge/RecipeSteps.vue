<script setup lang="ts">
import { useAppState } from "@/composables/useAppState";
import { usePracticeLanguage } from "@/composables/usePracticeLanguage";
import { ref } from "vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import type { Formula, Step } from "@/simulation/core/recipe";
import { tools } from "@/simulation/core/plan";
import { actions } from "@/simulation/core/engine";
const props = defineProps<{ drink: Formula }>();
const { academyEnabled } = useAppState();
const full = ref(false);
const { caution } = usePracticeLanguage();
const { name, t, qty, itemName, zh, separator } = useBarLanguage();
function object(step: Step) {
    const material = props.drink.ingredients?.find((i) => i.ingredient.id === step.ingredient_id)?.ingredient;
    if (!material) return "";
    return name(material) + " " + qty({ amount: step.amount!, units: step.units!, amountMax: step.amount_max });
}
function tool(step: Step) {
    const entry = tools.find((tool) => tool.en === step.tool);
    return entry ? itemName(entry) : step.tool;
}
</script>
<template>
    <div class="expand stack recipe-steps">
        <h3>{{ t("learn.steps") }}</h3>
        <ol>
            <li v-for="s in drink.steps.slice(0, full ? undefined : 4)" :key="s.step">
                <div class="row">
                    <strong>{{ t("bench.action." + s.action) }}</strong>
                    <RouterLink
                        v-if="academyEnabled && full && s.action !== 'finish'"
                        class="text-btn"
                        :aria-label="t('school.practiceHere', { n: s.step })"
                        :to="{ name: 'studio', query: { mode: 'guide', recipe: drink.id, step: s.step } }"
                        >{{ t("learn.try") }} ↗</RouterLink
                    >
                    <span v-if="s.optional" class="tag">{{ t("learn.optional") }}</span>
                    <small v-if="s.tool">{{ tool(s) }}</small
                    ><small v-if="s.duration">{{ s.duration }} s</small>
                </div>
                <p v-if="zh">{{ s.description_zh }}</p>
                <p v-else>{{ object(s) }} {{ s.source ? t("bench.vessel." + s.source) : "" }} → {{ t("bench.vessel." + s.target) }}</p>
                <small v-if="s.ice_ml">{{ t("bench.iceEstimate", { kind: t("bench.ice." + (s.ice_kind ?? "cube")), ml: s.ice_ml }) }}</small>
                <small v-if="s.caution">{{ caution(s, drink) }}</small>
                <small v-if="s.alternatives.length && (zh || s.alternatives.every((a) => actions.some((k) => k === a)))">
                    · {{ t("learn.alternatives") }} {{ s.alternatives.map((a) => (actions.some((k) => k === a) ? t("bench.action." + a) : a)).join(separator) }}</small
                >
            </li>
        </ol>
        <div class="spread">
            <button v-if="drink.steps.length > 4" type="button" class="text-btn" :aria-expanded="full" @click="full = !full">
                {{ t(full ? "learn.openSteps" : "learn.showAllSteps", { n: drink.steps.length }) }}
            </button>
            <RouterLink v-if="academyEnabled" class="control" :to="{ name: 'studio', query: { recipe: drink.id, mode: 'guide' } }">{{ t("learn.practice") }} →</RouterLink>
        </div>
        <div v-if="zh && drink.zh?.tip" class="callout">
            <strong>{{ t("learn.tip") }}</strong>
            <p>{{ drink.zh.tip }}</p>
        </div>
    </div>
</template>
<style scoped>
.recipe-steps {
    margin-top: 1.2rem;
}
.recipe-steps ol {
    list-style: none;
    counter-reset: step;
    padding: 0 0.1rem;
    margin: 0;
}
.recipe-steps li {
    counter-increment: step;
    border-left: 1px solid var(--line);
    padding: 0 0 1.2rem 1.7rem;
    margin-left: 0.8rem;
}
.recipe-steps li:last-child {
    padding-bottom: 0;
    border: 0;
}
.recipe-steps li:before {
    content: counter(step);
    display: grid;
    place-items: center;
    position: absolute;
    left: -0.86rem;
    top: 0;
    width: 1.7rem;
    height: 1.7rem;
    border-radius: 50%;
    font-size: 0.82rem;
    background: var(--tint);
    color: var(--copper);
}
.recipe-steps li p {
    font-size: 0.95rem;
    margin-top: 0.2rem;
}
</style>
