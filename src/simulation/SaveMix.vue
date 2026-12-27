<script setup lang="ts">
import { computed, ref, shallowRef, onMounted, watch } from "vue";
import api from "@/api/BarAssistantClient";
import { useObjectUrl } from "@vueuse/core";
import { useAppState } from "@/composables/useAppState";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { glassOf, toolOf, tools } from "./core/plan";
import { analyze, fmt, type Formula } from "./core/recipe";
import { withWater, toolsFor } from "./core/lab";
import type { Workspace, Mix } from "./useWorkshop";
import type { ToolId } from "./rendering/types";

const props = defineProps<{ mix: Mix; workspace: Workspace; parent: Formula | null; photo?: Blob }>();
const emit = defineEmits<{ close: []; saved: [slug: string] }>();
const { t, name, itemName, qty, gearCopy, separator } = useBarLanguage();
const state = useAppState();
const title = ref(props.mix.name);
const preview = useObjectUrl(() => props.photo);
const includePhoto = ref(true);
let imageId: number | undefined;
const variant = ref(!!props.parent);
const note = ref("");
const tags = ref("");
const method = ref<number | null>(props.mix.method?.id ?? null);
const chosenTools = ref<ToolId[]>([...new Set(props.mix.tools)]);
const garnish = ref(props.mix.garnish);
const selectedMethod = computed(() => props.workspace.methods.find((m) => m.id === method.value));
const nativeWater = computed(() => withWater(props.mix.parts, selectedMethod.value?.dilution_percentage ?? 0));
const stats = computed(() => analyze(props.mix.parts, method.value === (props.mix.method?.id ?? null) ? props.mix.water : nativeWater.value, props.workspace.stock));
const description = ref("");
const instructions = ref(props.mix.instructions);
const plan = computed(() =>
    instructions.value === props.mix.instructions && method.value === (props.mix.method?.id ?? null) && garnish.value === props.mix.garnish ? props.mix.steps : undefined,
);
const glass = computed(() => glassOf(props.mix.glass));
const busy = ref(false);
const error = ref("");
const saved = ref("");
const savedNote = ref(false);
const added = ref(false);
const glassId = ref(props.workspace.glasses.find((g) => g.name === glass.value.en)?.id);
const toolIds = shallowRef(new Map(props.workspace.tools.map((m) => [m.name, m.id])));
const missing = computed(() => [...(glassId.value ? [] : [glass.value]), ...chosenTools.value.map(toolOf).filter((m) => !toolIds.value.has(m.en))]);
const draft = computed(() =>
    selectedMethod.value
        ? t("lab.defaultStep", {
              list: props.mix.parts
                  .filter((p) => !p.separate)
                  .map((p) => name(props.workspace.stock.get(p.id)!) + " " + qty(p))
                  .join(separator.value),
              method: name(selectedMethod.value),
              glass: itemName(glass.value),
          }) +
          props.mix.parts
              .filter((p) => p.separate)
              .map((p) => "\n" + t("bench.separate") + " · " + name(props.workspace.stock.get(p.id)!) + " " + qty(p))
              .join("")
        : "",
);

// Keep user-written title, notes and tags when quantities change in the editor.
watch(
    () => props.mix,
    (next, prev) => {
        if (next.glass !== prev.glass) glassId.value = props.workspace.glasses.find((g) => g.name === glass.value.en)?.id;
        if (instructions.value === prev.instructions) instructions.value = next.instructions;
        if (garnish.value === prev.garnish) garnish.value = next.garnish;
        if (next.method?.id !== prev.method?.id) {
            method.value = next.method?.id ?? null;
            chosenTools.value = [...next.tools];
        }
    },
);

function selectMethod() {
    chosenTools.value = toolsFor(selectedMethod.value ?? null);
    if (instructions.value === props.mix.instructions) instructions.value = "";
}

onMounted(() => {
    document.querySelector<HTMLInputElement>("#saved-recipe-name")?.focus();
});

async function persistNote() {
    const drink = (await api.getCocktail(saved.value))!.data;
    await api.saveNote({ resource: "cocktail", resource_id: drink.id, note: note.value.trim() });
    savedNote.value = true;
}

async function submit() {
    if (busy.value) return;
    error.value = "";
    busy.value = true;
    try {
        if (!saved.value) {
            if (added.value && state.isAdmin()) {
                if (!glassId.value)
                    glassId.value = Number(await api.saveGlass({ name: glass.value.en, description: gearCopy(glass.value.en).description, volume: glass.value.capacity, volume_units: "ml" }));
                for (const id of chosenTools.value) {
                    const tool = toolOf(id);
                    if (!toolIds.value.has(tool.en)) {
                        const created = await api.saveUtensil({ name: tool.en, description: gearCopy(tool.en).usage });
                        toolIds.value = new Map(toolIds.value).set(tool.en, Number(created));
                    }
                }
            }
            const estimate =
                t("lab.profile") +
                " · " +
                fmt(stats.value.total) +
                " ml · " +
                t("lab.water") +
                " " +
                fmt(stats.value.water) +
                " ml · " +
                t("lab.abv") +
                " " +
                (stats.value.abv === null ? "—" : stats.value.abv + "%");
            const text = instructions.value.trim() || draft.value;
            if (includePhoto.value && props.photo && !imageId) {
                const image = new File([props.photo], "bar-studio.jpg", { type: props.photo.type });
                const response = await api.uploadImages([{ image, sort: 1, copyright: t("lab.studioCredit") }]);
                imageId = response!.data[0]!.id;
            }
            const body = {
                images: includePhoto.value && imageId ? [imageId] : [],
                name: title.value.trim(),
                instructions: [text, missing.value.map(itemName).join(separator.value)].filter(Boolean).join("\n"),
                description: [description.value.trim(), estimate].filter(Boolean).join("\n\n"),
                garnish: garnish.value.trim() || null,
                tags: tags.value
                    .split(/[，,]/)
                    .map((v) => v.trim())
                    .filter(Boolean),
                glass_id: glassId.value ?? null,
                cocktail_method_id: method.value,
                preparation_steps: plan.value?.length ? plan.value : undefined,
                practice_water_ml: Math.abs(stats.value.water - nativeWater.value) > 0.00001 ? Number(stats.value.water.toFixed(4)) : undefined,
                parent_cocktail_id: variant.value ? props.parent!.id : null,
                utensils: chosenTools.value.map(toolOf).flatMap((tool) => toolIds.value.get(tool.en) ?? []),
                ingredients: props.mix.parts.map((part, index) => ({
                    ingredient_id: part.id,
                    sort: index + 1,
                    units: part.units,
                    amount: Number(part.amount.toFixed(4)),
                    amount_max: part.amountMax,
                    optional: part.optional ?? false,
                    note: part.note,
                    is_specified: part.specified ?? false,
                    substitutes: part.alternatives?.map((s) => ({ ingredient_id: s.ingredient.id, amount: s.amount, amount_max: s.amount_max, units: s.units })),
                })),
            };
            saved.value = await api.saveCocktail(body);
        }
        if (note.value.trim() && !savedNote.value) await persistNote();
        emit("saved", saved.value);
    } catch (e) {
        error.value = (e as Error).message;
    } finally {
        busy.value = false;
    }
}
</script>
<template>
    <form class="sheet stack save-mix" @submit.prevent="submit">
        <div class="spread">
            <h2>{{ t(variant ? "lab.variant" : "lab.save") }}</h2>
            <button class="text-btn" type="button" :disabled="busy" @click="emit('close')">{{ t("learn.cancel") }}</button>
        </div>
        <fieldset :disabled="!!saved || busy" class="fields">
            <label v-if="preview" class="check wide cover">
                <img :src="preview" alt="" width="78" height="78" />
                <input type="checkbox" v-model="includePhoto" data-testid="save-photo" />
                <span
                    >{{ t("lab.includePhoto") }}<small>{{ t("lab.renderNote") }}</small></span
                >
            </label>
            <label v-if="parent" class="check wide"><input v-model="variant" type="checkbox" />{{ t("lab.variantOf", { name: name(parent) }) }}</label>
            <label>{{ t("lab.newName") }}<input id="saved-recipe-name" v-model="title" type="text" required maxlength="200" pattern=".*\S.*" /></label>
            <label v-if="workspace.methods.length"
                >{{ t("lab.method")
                }}<select v-model="method" required @change="selectMethod">
                    <option :value="null" disabled>{{ t("learn.methods") }}</option>
                    <option v-for="m in workspace.methods" :key="m.id" :value="m.id">{{ name(m) }}</option>
                </select></label
            >
            <label class="wide"
                >{{ t("lab.steps") }}<textarea v-model="instructions" rows="4" :placeholder="method ? draft : t('lab.manualInstructions')" :required="!method"></textarea>
            </label>
            <small class="wide">{{ t(plan?.length ? "lab.exactPlan" : "lab.autoPlan") }}</small>
            <label>{{ t("lab.garnish") }}<input v-model="garnish" type="text" /></label>
            <label>{{ t("lab.tags") }}<input v-model="tags" type="text" /></label>
            <details class="wide">
                <summary>{{ t("learn.tools") }} · {{ chosenTools.map((id) => itemName(toolOf(id))).join(separator) || t("learn.add") }}</summary>
                <div class="row">
                    <label v-for="tool in tools" :key="tool.model" class="check"><input v-model="chosenTools" type="checkbox" :value="tool.model" />{{ itemName(tool) }}</label>
                </div>
            </details>
            <div v-if="missing.length" class="callout wide">
                {{ t("lab.missingGear") }} · {{ missing.map(itemName).join("、") }}
                <label v-if="state.isAdmin()" class="check"><input v-model="added" type="checkbox" />{{ t("lab.addGear") }}</label>
            </div>
            <label class="wide">{{ t("lab.description") }}<textarea v-model="description" rows="2"></textarea></label>
            <label class="wide">{{ t("lab.notes") }}<textarea v-model="note" rows="3" :placeholder="t('lab.realTaste')"></textarea></label>
        </fieldset>
        <small>{{ itemName(glass) }} · {{ fmt(stats.total) }} ml · {{ stats.abv === null ? "—" : stats.abv + "%" }} · {{ t("lab.noStock") }}</small>
        <p v-if="error" role="alert" class="warn">{{ saved ? t("lab.noteError") : "" }} {{ error }}</p>
        <div class="row">
            <button type="submit" class="cta" :disabled="busy || !title.trim() || !mix.parts.length || (!method && !instructions.trim())">
                {{ t(busy ? "lab.saving" : saved ? "lab.retryNote" : "lab.confirmSave") }}
            </button>
            <RouterLink v-if="saved" :to="{ name: 'cocktails.show', params: { id: saved } }">{{ t("lab.open") }}</RouterLink>
        </div>
    </form>
</template>
<style scoped>
.save-mix {
    max-width: 760px;
    margin: 1.2rem auto;
}
fieldset {
    border: 0;
    padding: 0;
    min-width: 0;
}
.save-mix .check {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.94rem;
    color: var(--ink);
    padding: 0.25rem 0;
}
.save-mix .cover {
    gap: 0.7rem;
}
.cover img {
    border-radius: 6px;
}
.cover small {
    display: block;
    line-height: 1.7;
}
.save-mix details .row {
    margin-top: 0.7rem;
}
</style>
