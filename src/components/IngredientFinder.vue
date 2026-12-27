<template>
    <div class="ingredient-finder">
        <input
            ref="search"
            v-model="query"
            class="form-input ingredient-finder__search-input"
            type="search"
            :aria-label="t('placeholder.search-ingredients')"
            :placeholder="t('catalogBrowse.ingredientSearch')"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck="false"
            maxlength="512"
            @keydown.enter.prevent
        />
        <p v-if="degraded" role="status">{{ t("catalogBrowse.searchFallback") }}</p>
        <p v-if="loading" role="status">{{ t("learn.loading") }}</p>
        <div v-else-if="failed" role="alert">
            {{ t("catalogBrowse.error") }}
            <button class="button" type="button" @click="retry">{{ t("learn.retry") }}</button>
        </div>
        <div v-else class="ingredient-finder__options" :aria-busy="creating">
            <p v-if="!matches.ingredients.length">{{ t("ingredients-not-found") }}</p>
            <button
                v-for="item in matches.ingredients"
                :key="item.id"
                type="button"
                class="ingredient-finder__option"
                :aria-pressed="selectedIngredients.includes(item.id)"
                :disabled="creating || disabledIngredients.includes(item.id)"
                @click="emit('ingredientSelected', item)"
            >
                <CatalogSearchHit :item="item" :query="query" />
                <span v-if="selectedIngredients.includes(item.id)" aria-hidden="true">✓</span>
            </button>
            <button v-if="mayCreate" type="button" class="ingredient-finder__options__create" :disabled="creating" @click="newIngredient">
                {{ creating ? t("learn.loading") : t("ingredient.dialog.create-ingredient", { name: query.trim() }) }}
            </button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from "vue";
import CatalogSearchHit from "./Search/CatalogSearchHit.vue";
import BarAssistantClient from "@/api/BarAssistantClient";
import AppState from "@/AppState";
import type { SearchResults } from "@/api/SearchResults";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { ingredientHit, useCatalogSearch } from "@/composables/useCatalogSearch";
import { useSaltRimToast } from "@/composables/toast";

interface Props {
    selectedIngredients?: number[];
    initialQuery?: string | null;
    maxHits?: number;
    disabledIngredients?: number[];
}

const { selectedIngredients = [], initialQuery = null, maxHits = 15, disabledIngredients = [] } = defineProps<Props>();
const emit = defineEmits<{ ingredientSelected: [ing: SearchResults["ingredient"]] }>();
const { t, name } = useBarLanguage();
const toast = useSaltRimToast();
const appState = new AppState();
const { query, matches, loading, failed, degraded, retry } = useCatalogSearch("ingredients", maxHits, initialQuery);
const search = useTemplateRef<HTMLInputElement>("search");
const creating = ref(false);
const mayCreate = computed(() => {
    const key = query.value.trim().toLowerCase();
    return (
        key &&
        (appState.isAdmin() || appState.isGeneral()) &&
        !matches.value.ingredients.some((item) => [item.name, item.zh?.name, ...(item.zh?.aliases ?? [])].some((value) => value?.toLowerCase() === key))
    );
});

onMounted(() => search.value?.focus());
async function newIngredient() {
    creating.value = true;
    try {
        const id = await BarAssistantClient.saveIngredient({ name: query.value.trim() });
        const ingredient = (await BarAssistantClient.getIngredient(id))?.data;
        if (!ingredient) throw new Error(t("ingredient.dialog.new-ingredient-fail"));
        toast.default(t("ingredient.dialog.new-ingredient-success", { name: name(ingredient) }));
        emit("ingredientSelected", ingredientHit(ingredient, appState.bar.id));
    } catch {
        toast.error(t("ingredient.dialog.new-ingredient-fail"));
    } finally {
        creating.value = false;
    }
}
</script>

<style scoped>
.ingredient-finder__search-input {
    width: 100%;
    margin-bottom: 0.5rem;
}
.ingredient-finder__options {
    max-height: min(42dvh, 320px);
    overflow-y: auto;
}
.ingredient-finder__option,
.ingredient-finder__options__create {
    display: flex;
    width: 100%;
    align-items: center;
    gap: 0.5rem;
    background: transparent;
    font: inherit;
    color: var(--copper);
    border: 0;
    border-bottom: 1px solid var(--line);
    padding: 0.48rem;
    cursor: pointer;
    overflow-wrap: anywhere;
}
.ingredient-finder__option:is(:hover, :focus-visible, [aria-pressed="true"]) {
    background: var(--tint);
}
.ingredient-finder button:disabled {
    opacity: 0.45;
    cursor: not-allowed;
}
.ingredient-finder p {
    margin: 0.5rem 0;
    font-size: 0.86rem;
    color: var(--muted);
}
</style>
