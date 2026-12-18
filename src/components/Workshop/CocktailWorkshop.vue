<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { useRoute } from "vue-router";
import { useI18n } from "vue-i18n";
import Sortable from "sortablejs";
import PageHeader from "@/components/PageHeader.vue";
import OverlayLoader from "@/components/OverlayLoader.vue";
import SaltRimDialog from "@/components/Dialog/SaltRimDialog.vue";
import SaltRimRadio from "@/components/SaltRimRadio.vue";
import SaltRimSpinner from "@/components/SaltRimSpinner.vue";
import GlassSelector from "@/components/GlassSelector.vue";
import CocktailFinderBasic from "@/components/CocktailFinderBasic.vue";
import WorkshopIngredientRow from "@/components/Workshop/WorkshopIngredientRow.vue";
import WorkshopIngredientModal from "@/components/Workshop/WorkshopIngredientModal.vue";
import WorkshopRatioBar from "@/components/Workshop/WorkshopRatioBar.vue";
import WorkshopMetricsPanel from "@/components/Workshop/WorkshopMetricsPanel.vue";
import WorkshopSimilarCocktails from "@/components/Workshop/WorkshopSimilarCocktails.vue";
import WorkshopIterationsPanel from "@/components/Workshop/WorkshopIterationsPanel.vue";
import WorkshopTemplatesDialog from "@/components/Workshop/WorkshopTemplatesDialog.vue";
import WorkshopDraftList from "@/components/Workshop/WorkshopDraftList.vue";
import BarAssistantClient from "@/api/BarAssistantClient";
import AppState from "@/AppState";
import { useRecipeWorkshop } from "@/composables/cocktail/useRecipeWorkshop";
import type { WorkshopTemplate } from "@/composables/cocktail/workshopTemplates";
import type { WorkshopRow } from "@/composables/cocktail/useRecipeWorkshop";
import type { components } from "@/api/api";
import type { SearchResults } from "@/api/SearchResults";

type CocktailMethod = components["schemas"]["CocktailMethod"];
type Glass = components["schemas"]["Glass"];
type SearchResultCocktail = SearchResults["cocktail"];
type SimilarCocktail = NonNullable<components["schemas"]["CocktailWorkshopAnalysis"]["similar_cocktails"]>[number];

const { t } = useI18n();
const route = useRoute();
const appState = new AppState();

const {
    draft,
    rows,
    name,
    notes,
    methodId,
    glassId,
    parentId,
    parentName,
    analysis,
    ingredientNames,
    onlyBarShelf,
    iterations,
    promotedCocktailId,
    specSummary,
    drafts,
    isLoadingDrafts,
    isLoadingDraft,
    isAnalyzing,
    isPromoting,
    isLoggingIteration,
    saveState,
    fetchDrafts,
    loadDraft,
    resetForm,
    initializeFromRoute,
    addIngredient,
    removeRow,
    updateRow,
    applySortOrder,
    applyTemplate,
    loadCocktailAsDraft,
    logIteration,
    updateIteration,
    deleteIteration,
    restoreIteration,
    deleteDraft,
    promote,
} = useRecipeWorkshop();

const methods = ref<CocktailMethod[]>([]);
const glasses = ref<Glass[]>([]);
const showTemplatesDialog = ref(false);
const showGlassDialog = ref(false);
const showLoadCocktailDialog = ref(false);
const showDraftsDrawer = ref(false);
const showIngredientDialog = ref(false);
const ingredientModalRowKey = ref<string | null>(null);
const pendingIngredientRowKey = ref<string | null>(null);
const sortable = ref<any>(null);
const ingredientsList = useTemplateRef<HTMLUListElement>("ingredientsList");

const translatableMethods = computed(() => {
    const methodsWithTranslations = ["Shake", "Stir", "Build", "Blend", "Muddle", "Layer"];

    return methods.value.map((method) => {
        if (methodsWithTranslations.includes(method.name)) {
            return {
                ...method,
                name: t("method." + method.name),
            };
        }

        return method;
    });
});

const selectedGlass = computed<Glass | null>({
    get() {
        return glasses.value.find((glass) => glass.id === glassId.value) ?? null;
    },
    set(glass) {
        glassId.value = glass?.id ?? null;
    },
});

const ingredientModalRow = computed(() => rows.value.find((row) => row.key === ingredientModalRowKey.value) ?? null);
const metrics = computed(() => analysis.value?.metrics ?? null);
const similarCocktails = computed(() => analysis.value?.similar_cocktails ?? []);
const suggestedIngredients = computed(() => analysis.value?.suggested_ingredients ?? []);

const saveIndicator = computed(() => {
    if (isPromoting.value) {
        return "";
    }

    switch (saveState.value) {
        case "dirty":
            return t("workshop.autosave-pending");
        case "saving":
            return t("workshop.autosave-saving");
        case "saved":
            return t("workshop.autosave-saved");
        case "error":
            return t("workshop.autosave-error");
        default:
            return "";
    }
});

let sortableInitScheduled = false;

function destroySortable() {
    if (!sortable.value) {
        return;
    }

    const instance = sortable.value;
    sortable.value = null;
    instance.destroy();
}

function initSortable() {
    destroySortable();

    if (sortableInitScheduled) {
        return;
    }

    sortableInitScheduled = true;

    nextTick(() => {
        sortableInitScheduled = false;
        destroySortable();

        if (!ingredientsList.value) {
            return;
        }

        sortable.value = Sortable.create(ingredientsList.value, {
            handle: ".drag-handle",
            ghostClass: "block-container--placeholder",
            animation: 150,
            onEnd: () => {
                if (!sortable.value) {
                    return;
                }

                applySortOrder(sortable.value.toArray() as string[]);
            },
        });
    });
}

function onSelectTemplate(template: WorkshopTemplate) {
    applyTemplate(template, methods.value);
    initSortable();
}

/**
 * Mirrors the cocktail form: adds a placeholder row and opens the ingredient
 * modal for it.
 */
function onAddIngredient() {
    const defaultAmounts: Record<string, { amount: number; units: string }> = {
        ml: { amount: 30, units: "ml" },
        oz: { amount: 1, units: "oz" },
        cl: { amount: 3, units: "cl" },
    };

    const defaults = defaultAmounts[appState.defaultUnit] ?? defaultAmounts.ml;
    addIngredient(null, defaults.amount, defaults.units);
    ingredientModalRowKey.value = rows.value[rows.value.length - 1]?.key ?? null;
    pendingIngredientRowKey.value = ingredientModalRowKey.value;
    showIngredientDialog.value = true;
}

function onEditIngredient(rowKey: string) {
    ingredientModalRowKey.value = rowKey;
    pendingIngredientRowKey.value = null;
    showIngredientDialog.value = true;
}

function onIngredientModalSave(row: WorkshopRow) {
    pendingIngredientRowKey.value = null;
    updateRow(row.key, row);
    showIngredientDialog.value = false;
}

function onIngredientModalClose() {
    showIngredientDialog.value = false;
}

function onIngredientDialogClosed() {
    if (pendingIngredientRowKey.value) {
        const row = rows.value.find((candidate) => candidate.key === pendingIngredientRowKey.value);

        if (row && row.ingredient_id == null) {
            removeRow(row.key);
        }

        pendingIngredientRowKey.value = null;
    }

    ingredientModalRowKey.value = null;
}

function onSelectCocktail(cocktail: SearchResultCocktail) {
    showLoadCocktailDialog.value = false;
    loadCocktailAsDraft(cocktail.id);
    initSortable();
}

function onSelectDraft(draftId: number) {
    showDraftsDrawer.value = false;
    loadDraft(draftId).then(() => initSortable());
}

function onNewDraft() {
    showDraftsDrawer.value = false;
    resetForm();
    initSortable();
}

function onLinkParent(item: SimilarCocktail) {
    parentId.value = item.cocktail_id ?? null;
    parentName.value = item.name ?? null;
}

watch(
    () => route.params.id,
    (newId, oldId) => {
        if (newId !== oldId && newId) {
            loadDraft(Number(newId)).then(() => initSortable());
        }
    }
);

watch(rows, () => initSortable(), { deep: false });

onBeforeUnmount(() => destroySortable());

onMounted(async () => {
    const [glassesData, methodsData] = await Promise.all([
        BarAssistantClient.getGlasses(),
        BarAssistantClient.getCocktailMethods(),
    ]);

    glasses.value = glassesData?.data ?? [];
    methods.value = methodsData?.data ?? [];

    await Promise.all([fetchDrafts(), initializeFromRoute()]);

    initSortable();
});
</script>

<template>
    <PageHeader>
        {{ t("workshop.title") }}
        <template #actions>
            <button type="button" class="button button--outline" @click.prevent="showDraftsDrawer = true">
                {{ t("workshop.drafts") }} <span v-if="drafts.length > 0">({{ drafts.length }})</span>
            </button>
            <WorkshopTemplatesDialog v-model="showTemplatesDialog" @select="onSelectTemplate">
                <template #trigger>
                    <button type="button" class="button button--outline" @click.prevent="showTemplatesDialog = true">{{ t("workshop.templates") }}</button>
                </template>
            </WorkshopTemplatesDialog>
            <SaltRimDialog v-model="showLoadCocktailDialog">
                <template #trigger>
                    <button type="button" class="button button--outline" @click.prevent="showLoadCocktailDialog = true">{{ t("workshop.load-cocktail") }}</button>
                </template>
                <template #dialog>
                    <div class="dialog-title">{{ t("workshop.load-cocktail") }}</div>
                    <CocktailFinderBasic @cocktail-selected="onSelectCocktail" />
                </template>
            </SaltRimDialog>
            <SaltRimDialog v-model="showIngredientDialog" @dialog-closed="onIngredientDialogClosed">
                <template #trigger><span /></template>
                <template #dialog>
                    <WorkshopIngredientModal
                        v-if="ingredientModalRow"
                        v-model:only-bar-shelf="onlyBarShelf"
                        :row="ingredientModalRow"
                        :suggestions="suggestedIngredients"
                        :is-loading="isAnalyzing"
                        @save="onIngredientModalSave"
                        @close="onIngredientModalClose"
                    />
                </template>
            </SaltRimDialog>
            <button type="button" class="button button--dark" :disabled="isPromoting" @click.prevent="promote">
                {{ t("workshop.save-as-cocktail") }}
            </button>
        </template>
    </PageHeader>

    <OverlayLoader v-if="isLoadingDraft" />

    <div class="cocktail-workshop">
        <div class="cocktail-workshop__main">
            <div class="block-container block-container--padded">
                <div class="form-group">
                    <label class="form-label" for="workshop-name">{{ t("workshop.draft-name") }}:</label>
                    <input id="workshop-name" v-model="name" class="form-input" type="text" :placeholder="t('workshop.untitled')" />
                    <p class="form-input-hint cocktail-workshop__autosave" :class="{ 'cocktail-workshop__autosave--error': saveState === 'error' }">
                        <template v-if="saveIndicator">{{ saveIndicator }}</template>
                        <template v-else-if="promotedCocktailId">{{ t("workshop.promoted-badge") }}</template>
                    </p>
                </div>
                <div v-if="parentName" class="form-group">
                    <label class="form-label">{{ t("workshop.parent-cocktail") }}:</label>
                    <p>
                        {{ parentName }}
                        <a href="#" @click.prevent="parentId = null; parentName = null">{{ t("remove") }}</a>
                    </p>
                </div>
                <div class="form-group">
                    <label class="form-label" for="workshop-notes">{{ t("workshop.notes") }}:</label>
                    <textarea id="workshop-notes" v-model="notes" rows="3" class="form-input" :placeholder="t('workshop.notes-placeholder')"></textarea>
                </div>
            </div>

            <h3 class="form-section-title">{{ t("ingredient.ingredients") }}</h3>
            <div class="block-container block-container--padded block-container--inset">
                <ul ref="ingredientsList" v-show="rows.length > 0" class="cocktail-workshop__ingredients">
                    <WorkshopIngredientRow
                        v-for="(row, index) in rows"
                        :key="row.key"
                        :row="row"
                        :index="index"
                        @remove="removeRow(row.key)"
                        @edit="onEditIngredient(row.key)"
                    />
                </ul>
                <p v-if="rows.length === 0" class="cocktail-workshop__onboard">{{ t("workshop.ingredients-empty") }}</p>
                <div style="text-align: center; margin-top: 10px">
                    <button type="button" class="button button--dark" @click="onAddIngredient()">{{ t("ingredient.add") }}</button>
                </div>
            </div>

            <h3 class="form-section-title">{{ t("workshop.method-and-glass") }}</h3>
            <div class="block-container block-container--padded">
                <div class="form-group" v-if="methods.length > 0">
                    <label class="form-label">{{ t("method-and-dilution") }}:</label>
                    <div class="cocktail-methods">
                        <SaltRimRadio v-for="method in translatableMethods" :key="method.id" v-model="methodId" :value="method.id" :title="method.name" :description="method.dilution_percentage + '%'" />
                    </div>
                </div>
                <div class="form-group">
                    <label class="form-label">{{ t("glass-type.title") }}:</label>
                    <SaltRimDialog v-model="showGlassDialog">
                        <template #trigger>
                            <button type="button" class="form-input form-input--auto-height form-input--button" @click="showGlassDialog = !showGlassDialog">
                                <template v-if="!selectedGlass">{{ t("workshop.select-glass") }}</template>
                                <div v-else class="cocktail-selected-glass">
                                    <div v-if="selectedGlass.images && selectedGlass.images.length > 0" class="cocktail-selected-glass__image">
                                        <img :src="selectedGlass.images[0].url ?? undefined" :alt="selectedGlass.images[0].copyright ?? undefined" />
                                    </div>
                                    <div>
                                        <h4>{{ selectedGlass.name }}</h4>
                                        <p v-if="selectedGlass.volume">{{ t("volume") }}: {{ selectedGlass.volume }} {{ selectedGlass.volume_units }}</p>
                                    </div>
                                </div>
                            </button>
                        </template>
                        <template #dialog>
                            <div class="dialog-title">{{ t("glass-type.title") }}</div>
                            <GlassSelector v-model="selectedGlass" :options="glasses" @glass-selected="showGlassDialog = false"></GlassSelector>
                            <div class="dialog-actions">
                                <button class="button button--outline" @click.prevent="showGlassDialog = false">{{ t("cancel") }}</button>
                            </div>
                        </template>
                    </SaltRimDialog>
                </div>
            </div>
            <div class="block-container block-container--padded">
                <h4>{{ t("workshop.iterations") }}</h4>
                <WorkshopIterationsPanel :iterations="iterations" :spec-summary="specSummary" :is-logging="isLoggingIteration" @log="logIteration($event.tastingNotes, $event.rating)" @update="(id, payload) => updateIteration(id, payload.tastingNotes, payload.rating)" @restore="restoreIteration" @delete="deleteIteration" />
            </div>
        </div>

        <aside class="cocktail-workshop__side">
            <div class="block-container block-container--padded">
                <h4>{{ t("workshop.metrics") }}</h4>
                <WorkshopMetricsPanel :metrics="metrics" :glass="selectedGlass" />
                <WorkshopRatioBar :entries="metrics?.ratio_bar ?? []" :trace="metrics?.trace_ingredients ?? []" />
            </div>
            <div class="block-container block-container--padded">
                <h4>
                    {{ t("workshop.similar-cocktails") }}
                    <SaltRimSpinner v-if="isAnalyzing" :size="14" />
                </h4>
                <WorkshopSimilarCocktails :items="similarCocktails" :ingredient-names="ingredientNames" :is-loading="isAnalyzing" @load="(cocktailId) => loadCocktailAsDraft(cocktailId)" @link-parent="onLinkParent" />
            </div>
        </aside>
    </div>

    <WorkshopDraftList v-model="showDraftsDrawer" :drafts="drafts" :active-id="draft?.id ?? null" :is-loading="isLoadingDrafts" @select="(draftItem) => onSelectDraft(draftItem.id)" @create="onNewDraft" @remove="(draftItem) => deleteDraft(draftItem.id)" />
</template>

<style scoped>
.cocktail-workshop {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 15px;

    @media (min-width: 1000px) {
        grid-template-columns: minmax(0, 1fr) 380px;
        align-items: start;
    }
}

.cocktail-workshop__main {
    min-width: 0;
}

.cocktail-workshop__side {
    display: flex;
    flex-direction: column;
    gap: 15px;
    min-width: 0;

    @media (min-width: 1000px) {
        position: sticky;
        top: 70px;
    }

    & h4 {
        margin-top: 0;
    }

    & .block-container {
        margin-bottom: 0;
    }
}

.cocktail-workshop__ingredients {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.cocktail-methods {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: var(--gap-size-3);
    margin-top: 0.5rem;
}

.cocktail-workshop__onboard {
    text-align: center;
    color: var(--color-text-muted, #888);
}

.cocktail-workshop__autosave {
    &--error {
        color: var(--color-danger, #c0392b);
    }
}
</style>
