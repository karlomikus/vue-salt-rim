<script setup lang="ts">
import { computed } from "vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { iceAmount, iceTypes } from "@/simulation/core/ice";
import { actions, vessels, moving, dispensing } from "@/simulation/core/engine";
import { tools, addStep } from "@/simulation/core/plan";
import type { Action, IceKind, VesselId } from "@/simulation/rendering/types";
import type { Formula, Step } from "@/simulation/core/recipe";
const props = defineProps<{ drink: Formula }>();
const steps = defineModel<Step[]>({ required: true });
const { name, t, itemName, qty } = useBarLanguage();
const grouped = computed(() => {
    const groups: Step[][] = [];
    for (const s of steps.value) {
        if (s.source === "jigger" && groups.at(-1)?.[0]?.action === "measure") groups.at(-1)!.push(s);
        else groups.push([s]);
    }
    return groups;
});
const fixed: Partial<Record<Action, VesselId>> = {
    measure: "jigger",
    shake: "shaker",
    dryShake: "shaker",
    blend: "blender",
    chill: "glass",
    rim: "glass",
    garnish: "glass",
    express: "glass",
    finish: "glass",
};
const extras = actions.filter((a) => !dispensing.includes(a) && a !== "finish");
const body = (s: Step) =>
    [
        s.ingredient_id ? name(props.drink.ingredients!.find((i) => i.ingredient.id === s.ingredient_id)!.ingredient) : "",
        s.ingredient_id ? qty({ amount: s.amount!, units: s.units! }) : "",
    ].join(" ");
function move(index: number, delta: number) {
    const groups = [...grouped.value];
    const [item] = groups.splice(index, 1);
    groups.splice(index + delta, 0, item!);
    steps.value = groups.flat();
}
function insert(index: number) {
    const groups = [...grouped.value];
    const next: Step[] = [];
    addStep(next, "stir", "glass", "", undefined, "Bar spoon");
    groups.splice(index, 0, next);
    steps.value = groups.flat();
}
function change(s: Step, action: Action) {
    s.action = action;
    s.target = fixed[action] ?? (s.target === "jigger" ? "glass" : s.target);
    s.source = moving.includes(action) ? (s.target === "shaker" ? "mixing" : "shaker") : null;
    s.tool = null;
    if (action === "ice") selectIce(s, "cube");
    else {
        delete s.ice_kind;
        delete s.ice_ml;
    }
}
function selectIce(s: Step, kind: IceKind) {
    s.ice_kind = kind;
    s.ice_ml = iceAmount(kind);
    s.tool = kind === "crushed" ? "Ice scoop" : "Ice tongs";
}
</script>
<template>
    <div class="step-editor stack-sm">
        <p class="callout">{{ t("learn.stepHelp") }}</p>
        <button type="button" class="control" @click="insert(0)">＋ {{ t("learn.addStep") }}</button>
        <details v-for="(group, i) in grouped" :key="i">
            <summary>{{ i + 1 }}. {{ group.map((s) => t("bench.action." + s.action)).join(" → ") }} {{ body(group[0]!) }}</summary>
            <div class="row">
                <button type="button" class="control" :disabled="!i || group[0]?.action === 'finish'" @click="move(i, -1)">↑ {{ t("learn.up") }}</button>
                <button type="button" class="control" :disabled="i >= grouped.length - 2" @click="move(i, 1)">↓ {{ t("learn.down") }}</button>
                <button
                    v-if="!group[0]?.ingredient_id && group[0]?.action !== 'finish'"
                    type="button"
                    class="text-btn"
                    @click="steps = steps.filter((step) => !group.includes(step))"
                >
                    {{ t("learn.remove") }}
                </button>
            </div>
            <div v-for="(s, k) of group" :key="k" class="fields">
                <label
                    >{{ t("learn.action") }}
                    <select
                        :value="s.action"
                        :disabled="group.length > 1 || s.action === 'finish' || (s.action === 'ice' && !!s.ingredient_id)"
                        @change="change(s, ($event.target as HTMLSelectElement).value as Action)"
                    >
                        <option
                            v-for="a in group.length > 1 || s.action === 'finish' || (s.action === 'ice' && s.ingredient_id)
                                ? [s.action]
                                : s.ingredient_id
                                  ? ['pour', 'layer', 'top']
                                  : extras"
                            :key="a"
                            :value="a"
                        >
                            {{ t("bench.action." + a) }}
                        </option>
                    </select>
                </label>
                <label v-if="s.source"
                    >{{ t("bench.source") }}
                    <select v-model="s.source" :disabled="s.source === 'jigger'">
                        <option v-for="id in vessels" :key="id" :value="id" :disabled="id === 'jigger' || id === s.target">{{ t("bench.vessel." + id) }}</option>
                    </select>
                </label>
                <label
                    >{{ t("learn.object") }}
                    <select v-model="s.target" :disabled="!!fixed[s.action]">
                        <option v-for="id in vessels" :key="id" :value="id" :disabled="id === s.source || id === 'jigger'">{{ t("bench.vessel." + id) }}</option>
                    </select>
                </label>
                <label
                    >{{ t("learn.tool") }}
                    <select v-model="s.tool">
                        <option :value="null">—</option>
                        <option v-for="tool in tools" :key="tool.en" :value="tool.en">{{ itemName(tool) }}</option>
                    </select>
                </label>
                <template v-if="s.action === 'ice' && !s.ingredient_id">
                    <label>
                        {{ t("learn.iceKind") }}
                        <select :value="s.ice_kind ?? 'cube'" @change="selectIce(s, ($event.target as HTMLSelectElement).value as IceKind)">
                            <option v-for="kind in iceTypes" :key="kind" :value="kind">{{ t("bench.ice." + kind) }}</option>
                        </select>
                    </label>
                    <label>
                        {{ t("learn.iceEstimate") }}
                        <input
                            type="number"
                            :value="s.ice_ml"
                            :placeholder="String(iceAmount(s.ice_kind ?? 'cube'))"
                            min="0.1"
                            max="1200"
                            step="any"
                            @input="s.ice_ml = ($event.target as HTMLInputElement).valueAsNumber || undefined"
                        />
                    </label>
                </template>
                <label>{{ t("learn.duration") }} <input v-model.number="s.duration" type="number" min=".01" max="86400" step="any" /></label>
                <label class="wide">{{ t("learn.instructions") }}<textarea v-model="s.description_zh" required maxlength="2000" rows="2"></textarea></label>
                <label>{{ t("learn.caution") }}<input v-model="s.caution" type="text" /></label>
                <label
                    >{{ t("learn.alternatives")
                    }}<input
                        type="text"
                        :value="s.alternatives.join('、')"
                        @change="
                            s.alternatives = ($event.target as HTMLInputElement).value
                                .split(/[,，、]/)
                                .map((x) => x.trim())
                                .filter(Boolean)
                        "
                /></label>
                <label v-if="!s.ingredient_id && s.source !== 'jigger' && s.action !== 'finish'" class="toggle"
                    ><input v-model="s.optional" type="checkbox" />{{ t("learn.optional") }}</label
                >
            </div>
            <button v-if="group[0]?.action !== 'finish'" type="button" class="text-btn" @click="insert(i + 1)">＋ {{ t("learn.addStep") }}</button>
        </details>
    </div>
</template>
<style scoped>
.step-editor details {
    padding: 0.65rem 0;
    border-bottom: 1px solid var(--line);
    font-size: 0.92rem;
}
.step-editor details[open] > summary {
    margin-bottom: 0.8rem;
}
.step-editor .fields {
    margin: 1rem 0;
}
.step-editor .toggle {
    display: flex;
    align-items: center;
}
</style>
