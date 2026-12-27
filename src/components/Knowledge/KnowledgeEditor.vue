<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import type { components } from "@/api/api";
import api from "@/api/BarAssistantClient";
import { useBarLanguage } from "@/composables/useBarLanguage";
import type { Formula, Step } from "@/simulation/core/recipe";
import StepEditor from "./StepEditor.vue";

type Ingredient = components["schemas"]["Ingredient"];
const props = defineProps<{ entity: Formula | Ingredient }>();
const emit = defineEmits<{ refresh: [] }>();
const { t, zh } = useBarLanguage();
const drink = "steps" in props.entity ? props.entity : undefined;
const text = props.entity.zh;
const open = ref(false),
    pending = ref(false),
    error = ref("");
const editable = ref(false);
const restore = ref(false);
const resetSteps = ref(false);
const level = ref<1 | 2 | 3 | null>(drink?.difficulty_profile.manual ? drink.difficulty : null);
const fields = drink ? ["name", "aliases", "description", "instructions", "garnish", "tip", "flavor"] : ["name", "aliases", "category", "description", "uses", "storage", "flavor"];
const labels: Record<string, string> = {
    name: "learn.zhName",
    aliases: "learn.alias",
    description: "description",
    instructions: "instructions",
    garnish: "garnish",
    tip: "learn.tip",
    category: "learn.category",
    uses: "learn.uses",
    storage: "learn.storage",
    flavor: "learn.flavors",
};
function original(key: string) {
    const raw = (text as Record<string, unknown> | null)?.[key];
    return Array.isArray(raw) ? raw.join("、") : String(raw ?? "");
}
const values = reactive<Record<string, string>>(Object.fromEntries(fields.map((key) => [key, original(key)])));
const steps = ref<Step[]>(drink?.steps.map((s) => ({ ...s, alternatives: [...s.alternatives] })) ?? []);
const changed = computed(() => fields.filter((key) => original(key) !== values[key]));
const split = (s: string) =>
    s
        .split(/[,，、]/)
        .map((w) => w.trim())
        .filter(Boolean);
async function save() {
    const edits = Object.fromEntries(changed.value.map((key) => [key, ["aliases", "flavor"].includes(key) ? split(values[key]!) : values[key]?.trim()]));
    const patch = restore.value ? { zh: null } : changed.value.length ? { zh: edits } : {};
    pending.value = true;
    error.value = "";
    try {
        if (drink) {
            const newSteps = steps.value.map((s, i) => ({ ...s, step: i + 1, duration: s.duration || null, caution: s.caution?.trim() || null }));
            await api.editCocktailKnowledge(drink.id, {
                ...patch,
                difficulty: level.value,
                ...(resetSteps.value ? { steps: null } : editable.value ? { steps: newSteps } : {}),
            });
        } else await api.editIngredientKnowledge(props.entity.id, patch);
        open.value = false;
        emit("refresh");
    } catch (e) {
        const err = e as Error & { body?: { errors?: Record<string, string[]> } };
        error.value =
            Object.values(err.body?.errors ?? {})
                .flat()
                .join(" ") || err.message;
    } finally {
        pending.value = false;
    }
}
</script>
<template>
    <div class="expand knowledge-edit">
        <button v-if="!open" type="button" class="text-btn" data-testid="edit-knowledge" @click="open = true">{{ t("learn.edit") }}</button>
        <form v-else class="sheet stack" @submit.prevent="save">
            <div class="spread">
                <h3>{{ t(zh ? "learn.modify" : "learn.difficulty") }}</h3>
                <button type="button" class="text-btn" @click="open = false">{{ t("learn.cancel") }}</button>
            </div>
            <label v-if="drink"
                >{{ t("learn.difficulty") }}
                <select v-model="level" data-testid="level-select">
                    <option :value="null">{{ t("learn.autoDifficulty") }}</option>
                    <option v-for="n in [1, 2, 3]" :key="n" :value="n">{{ t("learn.d" + n) }}</option>
                </select>
            </label>
            <label v-if="zh" class="toggle"><input v-model="restore" type="checkbox" />{{ t("learn.restoreText") }}</label>
            <template v-if="zh && !restore">
                <label v-for="field in fields" :key="field">
                    {{ t(labels[field]!) }}
                    <input
                        v-if="['name', 'category', 'aliases', 'flavor'].includes(field)"
                        v-model="values[field]"
                        type="text"
                        :required="field === 'name' && changed.includes('name')"
                        :data-field="field"
                        :placeholder="['aliases', 'flavor'].includes(field) ? t('learn.commas') : ''"
                    />
                    <textarea v-else v-model="values[field]" :rows="field === 'instructions' ? 5 : 3" :data-field="field"></textarea>
                </label>
            </template>
            <template v-if="zh && drink">
                <label v-if="drink.steps_manual || drink.steps_stale" class="toggle"><input v-model="resetSteps" type="checkbox" />{{ t("learn.restoreSteps") }}</label>
                <label v-if="!resetSteps" class="toggle"><input v-model="editable" data-testid="edit-steps" type="checkbox" />{{ t("learn.editSteps") }}</label>
                <StepEditor v-if="editable && !resetSteps" v-model="steps" :drink="drink" />
            </template>
            <p v-if="error" role="alert" class="warn">{{ error }}</p>
            <div class="row">
                <button class="cta" type="submit" :disabled="pending || (!drink && !restore && !changed.length)">{{ t("learn.save") }}</button>
                <button type="button" class="control" @click="open = false">{{ t("learn.cancel") }}</button>
            </div>
        </form>
    </div>
</template>
<style scoped>
.knowledge-edit form {
    margin: 0.75rem 0;
}
.knowledge-edit label.toggle {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    color: var(--ink);
}
.knowledge-edit textarea {
    resize: vertical;
}
</style>
