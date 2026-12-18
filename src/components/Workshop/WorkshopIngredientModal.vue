<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import AmountInput from "@/components/AmountInput.vue";
import IngredientFinder from "@/components/IngredientFinder.vue";
import IngredientFinderBasic from "@/components/IngredientFinderBasic.vue";
import SegmentedControl from "@/components/SegmentedControl.vue";
import WorkshopSuggestions from "@/components/Workshop/WorkshopSuggestions.vue";
import AppState from "@/AppState";
import { unitHandler } from "@/composables/useUnits";
import type { components } from "@/api/api";
import type { SearchResults } from "@/api/SearchResults";
import type { WorkshopRow } from "@/composables/cocktail/useRecipeWorkshop";
import { useBasicSearch } from "@/composables/useBasicSearch";

type IngredientBasic = components["schemas"]["IngredientBasic"];
type SearchResultIngredient = SearchResults["ingredient"];
type Suggestion = NonNullable<components["schemas"]["CocktailWorkshopAnalysis"]["suggested_ingredients"]>[number];
type IngredientTab = "select" | "suggestions";

const shouldUseBasicSearch = useBasicSearch();
const appState = new AppState();
const { t } = useI18n();

const props = withDefaults(
    defineProps<{
        row: WorkshopRow;
        suggestions?: Suggestion[];
        isLoading?: boolean;
    }>(),
    {
        suggestions: () => [],
        isLoading: false,
    },
);

const onlyBarShelf = defineModel<boolean>("onlyBarShelf", { default: false });

const emit = defineEmits<{
    save: [row: WorkshopRow];
    close: [];
}>();

const activeTab = ref<IngredientTab>("select");
const tabOptions = computed(() => [
    { label: t("workshop.ingredient-tab-select"), value: "select" },
    { label: t("workshop.ingredient-tab-suggestions"), value: "suggestions" },
]);

const localRow = ref<WorkshopRow>({
    ...props.row,
    ingredient: props.row.ingredient ? { ...props.row.ingredient } : null,
});

function save() {
    emit("save", { ...localRow.value, ingredient: localRow.value.ingredient ? { ...localRow.value.ingredient } : null });
    emit("close");
}

function cancel() {
    emit("close");
}

function selectIngredient(item: SearchResultIngredient) {
    localRow.value.ingredient_id = item.id;
    localRow.value.ingredient = {
        id: item.id,
        slug: item.slug,
        name: item.name,
        color: null,
        category: item.category ?? null,
    } as IngredientBasic;
    localRow.value.units = item.units ?? appState.defaultUnit;
}

function selectSuggestion(suggestion: Suggestion) {
    if (suggestion.ingredient_id == null) {
        return;
    }

    localRow.value.ingredient_id = suggestion.ingredient_id;
    localRow.value.ingredient = {
        id: suggestion.ingredient_id,
        slug: "",
        name: suggestion.name ?? "",
        color: null,
        category: suggestion.root_category_name ?? null,
    } as IngredientBasic;

    const convertible = !!suggestion.typical_units && unitHandler.isUnitConvertable(suggestion.typical_units);

    if (suggestion.typical_amount != null) {
        localRow.value.amount = convertible
            ? Math.round(unitHandler.convertFromTo(suggestion.typical_units!, suggestion.typical_amount, appState.defaultUnit) * 1000) / 1000
            : suggestion.typical_amount;
    }

    if (suggestion.typical_units) {
        localRow.value.units = convertible ? appState.defaultUnit : suggestion.typical_units;
    }

    activeTab.value = "select";
}
</script>

<template>
    <form @submit.prevent="save">
        <div class="dialog-title">{{ t("ingredient.title") }}</div>
        <p style="margin: 0 0 1rem 0">
            {{ t("ingredient.units-help") }}
        </p>
        <SegmentedControl v-model="activeTab" class="workshop-ingredient-modal__tabs" :options="tabOptions" :aria-label="t('ingredient.title')" />
        <div v-if="activeTab === 'select'" class="workshop-ingredient-modal__panel">
            <IngredientFinderBasic v-if="shouldUseBasicSearch" :selected-ingredients="localRow.ingredient_id != null ? [localRow.ingredient_id] : []" @ingredient-selected="selectIngredient" />
            <IngredientFinder
                v-else-if="!shouldUseBasicSearch && appState.bar.search_token"
                :search-token="appState.bar.search_token"
                :selected-ingredients="localRow.ingredient_id != null ? [localRow.ingredient_id] : []"
                @ingredient-selected="selectIngredient"
            />
        </div>
        <div v-else class="workshop-ingredient-modal__panel workshop-ingredient-modal__suggestions">
            <WorkshopSuggestions v-model:only-bar-shelf="onlyBarShelf" :suggestions="suggestions" :is-loading="isLoading" @add="selectSuggestion" />
        </div>
        <div class="selected-ingredient">
            <small>{{ t("ingredient.dialog.current") }}:</small>
            <p>{{ localRow.ingredient?.name ?? t("ingredient.name-placeholder") }}</p>
        </div>
        <label class="form-checkbox">
            <input v-model="localRow.optional" type="checkbox" />
            <span>{{ t("ingredient.dialog.optional-checkbox") }}</span>
        </label>
        <div class="ingredient-form-group">
            <div class="form-group">
                <label class="form-label form-label--required" for="workshop-ingredient-amount">{{ t("amount") }}:</label>
                <AmountInput id="workshop-ingredient-amount" v-model="localRow.amount" required></AmountInput>
            </div>
            <div class="form-group">
                <label class="form-label form-label--required" for="workshop-ingredient-units">{{ t("units") }}:</label>
                <input id="workshop-ingredient-units" v-model="localRow.units" class="form-input" type="text" list="workshop-common-units" required />
                <datalist id="workshop-common-units">
                    <option>ml</option>
                    <option>oz</option>
                    <option>cl</option>
                    <option>dashes</option>
                    <option>dash</option>
                    <option>barspoon</option>
                    <option>drops</option>
                    <option>topup</option>
                    <option>leaves</option>
                </datalist>
            </div>
        </div>
        <div class="form-group">
            <label class="form-label" for="workshop-ingredient-note">{{ t("note.title") }}:</label>
            <input id="workshop-ingredient-note" v-model="localRow.note" class="form-input" type="text" />
        </div>
        <div class="dialog-actions">
            <button type="button" class="button button--outline" @click="cancel">{{ t("cancel") }}</button>
            <button type="submit" class="button button--dark" :disabled="localRow.ingredient_id == null">{{ t("save") }}</button>
        </div>
    </form>
</template>

<style scoped>
.workshop-ingredient-modal__tabs {
    margin: 0 auto 12px auto;
}

.workshop-ingredient-modal__panel {
    min-height: 180px;
    max-height: 340px;
    overflow-y: auto;
}

.workshop-ingredient-modal__suggestions {
    padding: 0 2px;
}

.selected-ingredient {
    margin: 1rem 0;
    line-height: 1.3;
}

.selected-ingredient small {
    color: var(--clr-gray-500);
}

.selected-ingredient p {
    font-weight: var(--fw-bold);
    font-size: 1.5rem;
}

.ingredient-form-group {
    margin-top: 1rem;
    margin-bottom: 1rem;
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-size-1);
}

.ingredient-form-group .form-group {
    flex-basis: 150px;
    margin: 0;
}

.ingredient-form-group .form-group:last-child {
    flex-basis: 100px;
    flex-grow: 1;
}

.ingredient-form-group input {
    width: 100%;
}
</style>
