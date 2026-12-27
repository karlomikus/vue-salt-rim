<script setup lang="ts">
import { thumbnail } from "@/composables/thumbnail";
import { computed, ref, shallowRef } from "vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import RecipeShelf from "@/components/Knowledge/RecipeShelf.vue";
import CocktailRecipeCard from "@/components/CocktailRecipeCard.vue";
import type { Formula } from "@/simulation/core/recipe";
import { classics as profiles, type ClassicId } from "./reading";
import RecipeFilters from "./RecipeFilters.vue";
const { t, name } = useBarLanguage();
const ids = Object.keys(profiles.value);
const filters = ref<Record<string, string>>({});
// The shelf already returns the whole classic selection for this bar.
const classics = shallowRef<Formula[]>([]);
const key = ref("");
const facets: Record<string, (row: Formula) => string[]> = {
    difficulty: (row) => [String(row.difficulty)],
    base: (row) => row.bases,
    technique: (row) => row.techniques,
    flavor: (row) => row.flavors,
    tool: (row) => row.tools,
};
const available = computed(() => Object.fromEntries(Object.entries(facets).map(([field, values]) => [field, new Set(classics.value.flatMap(values))])));
const matches = computed(() => {
    const search = key.value.trim().toLowerCase();
    const selected = Object.entries(filters.value);
    return classics.value.filter((row) =>
        selected.every(([field, value]) => facets[field]!(row).includes(value)) &&
        (!search || [row.name, row.zh?.name, ...(row.zh?.aliases ?? [])].join(" ").toLowerCase().includes(search))
    );
});
</script>
<template>
    <div class="bar-title">
        <div>
            <h1>{{ t("school.classic") }}</h1>
        </div>
        <input type="search" v-model="key" :placeholder="t('learn.select')" :aria-label="t('learn.select')" />
    </div>
    <RecipeFilters v-model="filters" :available="available" />
    <RecipeShelf :ids="ids" :limit="ids.length" @loaded="classics = $event">
        <template #default>
            <div class="classic-grid">
                <RouterLink v-for="d in matches" :key="d.id" :to="'/academy/classic/' + d.catalog_id">
                    <CocktailRecipeCard :name="name(d)" :difficulty="d.difficulty" :image-url="thumbnail(d.images?.[0])" />
                    <span>{{ profiles[d.catalog_id as ClassicId].title }} <b>↗</b></span>
                </RouterLink>
            </div>
            <p v-if="!matches.length" class="minor">{{ t("learn.none") }}</p>
        </template>
        <template #empty
            ><p class="callout">{{ t("learn.noRecipe") }} {{ t("learn.official") }}</p></template
        >
    </RecipeShelf>
</template>
<style scoped>
.classic-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(245px, 100%), 1fr));
    gap: 1.2rem;
}
.classic-grid a {
    text-decoration: none;
    min-width: 0;
}
.classic-grid a > span {
    display: flex;
    gap: 0.55rem;
    justify-content: space-between;
    align-items: baseline;
    margin-top: 0.55rem;
    color: var(--ink);
    font-size: 0.92rem;
}
.classic-grid a > span b {
    color: var(--copper);
}
.classic-grid :deep(.cocktail-recipe-card) {
    aspect-ratio: 1.22;
}
@media (max-width: 640px) {
    .classic-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.9rem;
    }
    .classic-grid :deep(.cocktail-recipe-card) {
        aspect-ratio: auto;
        height: 190px;
    }
    .classic-grid :deep(.cocktail-recipe-card__title) {
        font-size: 1rem;
    }
    .classic-grid :deep(.cocktail-recipe-card__content) {
        padding: 0.6rem;
    }
    .classic-grid a > span {
        font-size: 0.82rem;
    }
}
</style>
