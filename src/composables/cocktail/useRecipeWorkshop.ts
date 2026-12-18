import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { useDebounceFn } from "@vueuse/core";
import BarAssistantClient from "@/api/BarAssistantClient";
import AppState from "@/AppState";
import { unitHandler } from "@/composables/useUnits";
import { useSaltRimToast } from "@/composables/toast";
import type { components } from "@/api/api";
import { matchMethodByName, templateIngredientRows, type WorkshopTemplate } from "./workshopTemplates";

type CocktailWorkshop = components["schemas"]["CocktailWorkshop"];
type CocktailWorkshopIteration = components["schemas"]["CocktailWorkshopIteration"];
type CocktailWorkshopAnalysis = components["schemas"]["CocktailWorkshopAnalysis"];
type CocktailWorkshopRequest = components["schemas"]["CocktailWorkshopRequest"];
type CocktailWorkshopAnalyzeRequest = components["schemas"]["CocktailWorkshopAnalyzeRequest"];
type IngredientBasic = components["schemas"]["IngredientBasic"];
type CocktailMethod = components["schemas"]["CocktailMethod"];
type Glass = components["schemas"]["Glass"];

/** Locally editable ingredient row of a workshop draft. */
export interface WorkshopRow {
    /** Client-side unique key, used for list rendering and drag & drop */
    key: string;
    ingredient_id: number | null;
    ingredient: IngredientBasic | null;
    amount: number | string | null;
    units: string;
    optional: boolean;
    note: string | null;
}

type SaveState = "idle" | "dirty" | "saving" | "saved" | "error";

let rowKeyCounter = 0;
function nextRowKey(): string {
    rowKeyCounter += 1;

    return `row-${rowKeyCounter}-${Date.now()}`;
}

function rowFromIngredient(ingredient: IngredientBasic | null, amount: number | string | null, units: string, optional = false, note: string | null = null): WorkshopRow {
    return {
        key: nextRowKey(),
        ingredient_id: ingredient?.id ?? null,
        ingredient: ingredient,
        amount: amount,
        units: units,
        optional: optional,
        note: note,
    };
}

export function useRecipeWorkshop() {
    const route = useRoute();
    const router = useRouter();
    const { t } = useI18n();
    const toast = useSaltRimToast();
    const appState = new AppState();

    const drafts = ref<CocktailWorkshop[]>([]);
    const draft = ref<CocktailWorkshop | null>(null);
    const rows = ref<WorkshopRow[]>([]);
    const name = ref("");
    const notes = ref("");
    const methodId = ref<number | null>(null);
    const glassId = ref<number | null>(null);
    const parentId = ref<number | null>(null);
    const parentName = ref<string | null>(null);
    const templateKey = ref<string | null>(null);
    const analysis = ref<CocktailWorkshopAnalysis | null>(null);
    const ingredientNames = ref<Record<number, string>>({});

    const isLoadingDrafts = ref(false);
    const isLoadingDraft = ref(false);
    const isAnalyzing = ref(false);
    const isSaving = ref(false);
    const isLoggingIteration = ref(false);
    const isPromoting = ref(false);
    const saveState = ref<SaveState>("idle");
    const onlyBarShelf = ref(false);

    let isHydrating = false;
    let saveSeq = 0;
    let analyzeSeq = 0;

    const hasDraftId = computed(() => draft.value?.id != null);
    const iterations = computed<CocktailWorkshopIteration[]>(() => draft.value?.iterations ?? []);
    const promotedCocktailId = computed(() => draft.value?.promoted_cocktail_id ?? null);

    const specSummary = computed(() => {
        return rows.value
            .filter((row) => row.ingredient_id != null)
            .map((row) => `${row.amount} ${row.units} ${row.ingredient?.name ?? ""}`)
            .join(" · ");
    });

    function hasMeaningfulContent(): boolean {
        return name.value.trim().length > 0 || rows.value.some((row) => row.ingredient_id != null);
    }

    function buildIngredientPayload() {
        return rows.value.map((row, index) => {
            return {
                ingredient_id: row.ingredient_id,
                amount: unitHandler.asDecimal(String(row.amount ?? 0)),
                units: row.units,
                sort: index + 1,
                optional: Boolean(row.optional),
                note: row.note,
            };
        });
    }

    function buildRequest(): CocktailWorkshopRequest {
        return {
            name: name.value.trim() || t("workshop.untitled"),
            notes: notes.value.trim() || null,
            cocktail_method_id: methodId.value,
            glass_id: glassId.value,
            parent_cocktail_id: parentId.value,
            template_key: templateKey.value,
            ingredients: buildIngredientPayload(),
        };
    }

    function buildAnalyzeRequest(): CocktailWorkshopAnalyzeRequest {
        return {
            cocktail_method_id: methodId.value,
            glass_id: glassId.value,
            only_bar_shelf: onlyBarShelf.value,
            similarLimit: 6,
            suggestionsLimit: 15,
            ingredients: buildIngredientPayload(),
        };
    }

    function hydrateFromWorkshop(workshop: CocktailWorkshop) {
        isHydrating = true;

        draft.value = workshop;
        name.value = workshop.name;
        notes.value = workshop.notes ?? "";
        methodId.value = workshop.cocktail_method_id ?? null;
        glassId.value = workshop.glass_id ?? null;
        parentId.value = workshop.parent_cocktail_id ?? null;
        parentName.value = workshop.parent_cocktail?.name ?? null;
        templateKey.value = workshop.template_key ?? null;
        rows.value = (workshop.ingredients ?? []).map((ingredient) =>
            rowFromIngredient(ingredient.ingredient ?? null, ingredient.amount, ingredient.units, ingredient.optional, ingredient.note ?? null)
        );

        nextTickHydration();
    }

    function nextTickHydration() {
        // Let watchers fire once with the hydration guard active.
        Promise.resolve().then(() => {
            isHydrating = false;
        });
    }

    function resetForm() {
        isHydrating = true;

        draft.value = null;
        name.value = "";
        notes.value = "";
        methodId.value = null;
        glassId.value = null;
        parentId.value = null;
        parentName.value = null;
        templateKey.value = null;
        rows.value = [];
        analysis.value = null;
        saveState.value = "idle";

        nextTickHydration();
    }

    async function fetchDrafts() {
        isLoadingDrafts.value = true;

        try {
            drafts.value = (await BarAssistantClient.getCocktailWorkshops())?.data ?? [];
        } catch (e: any) {
            toast.error(e?.message ?? t("server-error"));
        } finally {
            isLoadingDrafts.value = false;
        }
    }

    async function loadDraft(id: number) {
        isLoadingDraft.value = true;

        try {
            const workshop = (await BarAssistantClient.getCocktailWorkshop(id))?.data ?? null;

            if (workshop) {
                hydrateFromWorkshop(workshop);
                await runAnalysisNow();
            }
        } catch (e: any) {
            toast.error(e?.message ?? t("server-error"));
        } finally {
            isLoadingDraft.value = false;
        }
    }

    async function persistDraft(): Promise<number | null> {
        if (!hasMeaningfulContent()) {
            return null;
        }

        const seq = ++saveSeq;
        isSaving.value = true;
        saveState.value = "saving";

        try {
            if (draft.value?.id) {
                const updated = (await BarAssistantClient.updateCocktailWorkshop(draft.value.id, buildRequest()))?.data ?? null;

                if (seq === saveSeq && updated) {
                    draft.value = updated;
                }
            } else {
                const newId = await BarAssistantClient.saveCocktailWorkshop(buildRequest());

                if (seq === saveSeq && newId) {
                    const fresh = (await BarAssistantClient.getCocktailWorkshop(Number(newId)))?.data ?? null;

                    if (seq === saveSeq && fresh) {
                        draft.value = fresh;
                    }
                }
            }

            if (seq === saveSeq) {
                saveState.value = "saved";
            }

            return draft.value?.id ?? null;
        } catch (e: any) {
            if (seq === saveSeq) {
                saveState.value = "error";
                toast.error(e?.message ?? t("workshop.save-error"));
            }

            return null;
        } finally {
            if (seq === saveSeq) {
                isSaving.value = false;
            }
        }
    }

    /** Debounced auto-save used for live editing. */
    const scheduleSave = useDebounceFn(() => persistDraft(), 800);

    const runAnalysisNow = useDebounceFn(async () => {
        const seq = ++analyzeSeq;
        isAnalyzing.value = true;

        try {
            const result = (await BarAssistantClient.analyzeCocktailWorkshop(buildAnalyzeRequest()))?.data ?? null;

            if (seq !== analyzeSeq) {
                return;
            }

            analysis.value = result;

            const similarIds = (analysis.value?.similar_cocktails ?? []).flatMap((similar) => [
                ...(similar.shared_ingredient_ids ?? []),
                ...(similar.missing_from_draft ?? []),
                ...(similar.extra_in_draft ?? []),
            ]);

            await resolveIngredientNames([...new Set(similarIds)].slice(0, 40));
        } catch (e) {
            // Silent failures for live analysis, the panel simply keeps its previous state.
        } finally {
            if (seq === analyzeSeq) {
                isAnalyzing.value = false;
            }
        }
    }, 400);

    async function resolveIngredientNames(ids: number[]) {
        const missing = ids.filter((id) => ingredientNames.value[id] == null);

        await Promise.all(
            missing.map(async (id) => {
                try {
                    const ingredient = (await BarAssistantClient.getIngredient(String(id)))?.data;

                    if (ingredient) {
                        ingredientNames.value[id] = ingredient.name;
                    }
                } catch (e) {
                    // Ignore, badge falls back to the raw id.
                }
            })
        );
    }

    function onDraftChanged() {
        if (isHydrating) {
            return;
        }

        saveState.value = "dirty";
        scheduleSave();
        runAnalysisNow();
    }

    watch([name, notes, methodId, glassId, parentId, templateKey], onDraftChanged);
    watch(rows, onDraftChanged, { deep: true });
    watch(onlyBarShelf, () => {
        if (!isHydrating) {
            runAnalysisNow();
        }
    });

    function addIngredient(ingredient: IngredientBasic | null, amount: number | string | null = null, units: string | null = null) {
        rows.value.push(
            rowFromIngredient(ingredient, amount ?? "", units ?? appState.defaultUnit)
        );
    }

    function removeRow(key: string) {
        const index = rows.value.findIndex((row) => row.key === key);

        if (index !== -1) {
            rows.value.splice(index, 1);
        }
    }

    function setRowIngredient(key: string, ingredient: { id: number; name: string; color?: string | null; category?: string | null }) {
        const row = rows.value.find((candidate) => candidate.key === key);

        if (!row) {
            return;
        }

        row.ingredient = {
            id: ingredient.id,
            slug: "",
            name: ingredient.name,
            color: ingredient.color ?? null,
            category: ingredient.category ?? null,
        } as IngredientBasic;
        row.ingredient_id = ingredient.id;
    }

    function updateRow(key: string, patch: Partial<WorkshopRow>) {
        const row = rows.value.find((candidate) => candidate.key === key);

        if (row) {
            Object.assign(row, patch);
        }
    }

    function applySortOrder(orderedKeys: string[]) {
        rows.value.sort((a, b) => {
            const indexA = orderedKeys.indexOf(a.key);
            const indexB = orderedKeys.indexOf(b.key);

            return (indexA === -1 ? orderedKeys.length : indexA) - (indexB === -1 ? orderedKeys.length : indexB);
        });
    }

    function applyTemplate(template: WorkshopTemplate, methods: CocktailMethod[]) {
        isHydrating = true;

        templateKey.value = template.key;
        rows.value = templateIngredientRows(template, appState.defaultUnit).map((templateRow) =>
            rowFromIngredient(null, templateRow.amount, templateRow.units, templateRow.optional)
        );

        const matchedMethod = matchMethodByName(template.method, methods);

        if (matchedMethod) {
            methodId.value = matchedMethod.id;
        }

        if (!name.value.trim()) {
            name.value = t(template.nameKey);
        }

        nextTickHydration();
    }

    async function loadCocktailAsDraft(cocktailId: number, options: { asParent?: boolean } = {}) {
        isLoadingDraft.value = true;

        try {
            const cocktail = (await BarAssistantClient.getCocktail(String(cocktailId)))?.data ?? null;

            if (!cocktail) {
                return;
            }

            isHydrating = true;

            if (options.asParent) {
                parentId.value = cocktail.id;
                parentName.value = cocktail.name;
            } else {
                resetForm();
                name.value = t("workshop.riff-name", { name: cocktail.name });
                parentId.value = cocktail.id;
                parentName.value = cocktail.name;
                methodId.value = cocktail.method?.id ?? null;
                glassId.value = cocktail.glass?.id ?? null;

                rows.value = (cocktail.ingredients ?? []).map((cocktailIngredient) => {
                    const ingredient = cocktailIngredient.ingredient;
                    const units = unitHandler.isUnitConvertable(cocktailIngredient.units) ? appState.defaultUnit : cocktailIngredient.units;
                    const amount = unitHandler.isUnitConvertable(cocktailIngredient.units)
                        ? Math.round(unitHandler.convertFromTo(cocktailIngredient.units, unitHandler.asDecimal(String(cocktailIngredient.amount)), appState.defaultUnit) * 1000) / 1000
                        : unitHandler.asDecimal(String(cocktailIngredient.amount));

                    return rowFromIngredient(
                        ingredient
                            ? ({
                                  id: ingredient.id,
                                  slug: ingredient.slug ?? "",
                                  name: ingredient.name,
                                  color: ingredient.color ?? null,
                                  category: ingredient.category ?? null,
                              } as IngredientBasic)
                            : null,
                        amount,
                        units,
                        cocktailIngredient.optional,
                        cocktailIngredient.note ?? null
                    );
                });
            }

            nextTickHydration();
            await runAnalysisNow();
        } catch (e: any) {
            toast.error(e?.message ?? t("server-error"));
        } finally {
            isLoadingDraft.value = false;
        }
    }

    async function startFromIngredient(ingredientId: number) {
        try {
            const ingredient = (await BarAssistantClient.getIngredient(String(ingredientId)))?.data;

            if (ingredient) {
                addIngredient(
                    {
                        id: ingredient.id,
                        slug: ingredient.slug,
                        name: ingredient.name,
                        color: ingredient.color ?? null,
                        category: null,
                    } as IngredientBasic,
                    "",
                    appState.defaultUnit
                );
            }
        } catch (e: any) {
            toast.error(e?.message ?? t("server-error"));
        }
    }

    function addSuggestion(suggestion: NonNullable<CocktailWorkshopAnalysis["suggested_ingredients"]>[number]) {
        if (suggestion.ingredient_id == null) {
            return;
        }

        const emptySlot = rows.value.find((row) => row.ingredient_id == null);

        if (emptySlot) {
            setRowIngredient(emptySlot.key, { id: suggestion.ingredient_id, name: suggestion.name ?? "" });
            return;
        }

        const units = suggestion.typical_units && unitHandler.isUnitConvertable(suggestion.typical_units) ? appState.defaultUnit : suggestion.typical_units ?? appState.defaultUnit;
        let amount: number | string | null = "";

        if (suggestion.typical_amount != null) {
            amount =
                suggestion.typical_units && unitHandler.isUnitConvertable(suggestion.typical_units)
                    ? Math.round(unitHandler.convertFromTo(suggestion.typical_units, suggestion.typical_amount, appState.defaultUnit) * 1000) / 1000
                    : suggestion.typical_amount;
        }

        addIngredient({ id: suggestion.ingredient_id, slug: "", name: suggestion.name ?? "" } as IngredientBasic, amount, units);
    }

    async function logIteration(tastingNotes: string | null, rating: number | null) {
        if (!draft.value?.id) {
            await persistDraft();
        }

        if (!draft.value?.id) {
            toast.error(t("workshop.save-error"));

            return false;
        }

        isLoggingIteration.value = true;

        try {
            const updated = (await BarAssistantClient.logCocktailWorkshopIteration(draft.value.id, {
                tastingNotes: tastingNotes || null,
                rating: rating,
            }))?.data ?? null;

            if (updated) {
                draft.value = updated;
            }

            toast.default(t("workshop.iteration-logged"));

            return true;
        } catch (e: any) {
            toast.error(e?.message ?? t("server-error"));

            return false;
        } finally {
            isLoggingIteration.value = false;
        }
    }

    async function updateIteration(iterationId: number, tastingNotes: string | null, rating: number | null) {
        if (!draft.value?.id) {
            return false;
        }

        try {
            const updated = (await BarAssistantClient.updateCocktailWorkshopIteration(draft.value.id, iterationId, {
                tastingNotes: tastingNotes || null,
                rating: rating,
            }))?.data ?? null;

            if (updated) {
                draft.value = updated;
            }

            return true;
        } catch (e: any) {
            toast.error(e?.message ?? t("server-error"));

            return false;
        }
    }

    async function deleteIteration(iterationId: number) {
        if (!draft.value?.id) {
            return false;
        }

        try {
            await BarAssistantClient.deleteCocktailWorkshopIteration(draft.value.id, iterationId);

            if (draft.value.iterations) {
                draft.value.iterations = draft.value.iterations.filter((iteration) => iteration.id !== iterationId);
            }

            if (draft.value.iterations_count > 0) {
                draft.value.iterations_count -= 1;
            }

            return true;
        } catch (e: any) {
            toast.error(e?.message ?? t("server-error"));

            return false;
        }
    }

    function restoreIteration(iteration: CocktailWorkshopIteration) {
        isHydrating = true;

        methodId.value = iteration.cocktail_method_id ?? null;
        glassId.value = iteration.glass_id ?? null;
        rows.value = (iteration.ingredients_snapshot ?? []).map((snapshot) =>
            rowFromIngredient(
                snapshot.ingredient_id
                    ? ({
                          id: snapshot.ingredient_id,
                          slug: "",
                          name: snapshot.ingredient_name ?? "",
                      } as IngredientBasic)
                    : null,
                snapshot.amount ?? "",
                snapshot.units ?? appState.defaultUnit,
                snapshot.optional ?? false,
                snapshot.note ?? null
            )
        );

        nextTickHydration();
        toast.default(t("workshop.iteration-restored", { version: iteration.version }));
    }

    async function deleteDraft(id: number) {
        try {
            await BarAssistantClient.deleteCocktailWorkshop(id);

            drafts.value = drafts.value.filter((candidate) => candidate.id !== id);

            if (draft.value?.id === id) {
                resetForm();
            }

            toast.default(t("workshop.draft-deleted"));

            return true;
        } catch (e: any) {
            toast.error(e?.message ?? t("server-error"));

            return false;
        }
    }

    async function promote() {
        isPromoting.value = true;

        try {
            await persistDraft();

            if (!draft.value?.id) {
                toast.error(t("workshop.save-error"));

                return false;
            }

            const result = await BarAssistantClient.promoteCocktailWorkshop(draft.value.id);
            const createdId = result?.data?.id;

            toast.default(t("workshop.promote-success"));

            if (createdId) {
                router.push({ name: "cocktails.form", query: { id: createdId } });
            }

            return true;
        } catch (e: any) {
            toast.error(e?.message ?? t("server-error"));

            return false;
        } finally {
            isPromoting.value = false;
        }
    }

    /**
     * Initializes the workshop from the current route: an existing draft id in
     * the path, or `fromCocktail` / `withIngredient` query seeds.
     */
    async function initializeFromRoute() {
        const draftId = route.params.id ? Number(route.params.id) : null;
        const fromCocktail = route.query.fromCocktail ? Number(route.query.fromCocktail) : null;
        const withIngredient = route.query.withIngredient ? Number(route.query.withIngredient) : null;

        if (draftId) {
            await loadDraft(draftId);
        } else if (fromCocktail) {
            resetForm();
            await loadCocktailAsDraft(fromCocktail);
        } else if (withIngredient) {
            resetForm();
            await startFromIngredient(withIngredient);
        }
    }

    return {
        // state
        drafts: computed(() => drafts.value),
        draft: computed(() => draft.value),
        rows,
        name,
        notes,
        methodId,
        glassId,
        parentId,
        parentName,
        templateKey,
        analysis,
        ingredientNames,
        onlyBarShelf,
        iterations,
        promotedCocktailId,
        specSummary,
        hasDraftId,
        isLoadingDrafts,
        isLoadingDraft,
        isAnalyzing,
        isSaving,
        isLoggingIteration,
        isPromoting,
        saveState,
        // actions
        fetchDrafts,
        loadDraft,
        resetForm,
        persistDraft,
        initializeFromRoute,
        addIngredient,
        removeRow,
        setRowIngredient,
        updateRow,
        applySortOrder,
        applyTemplate,
        loadCocktailAsDraft,
        addSuggestion,
        logIteration,
        updateIteration,
        deleteIteration,
        restoreIteration,
        deleteDraft,
        promote,
    };
}
