<template>
    <form class="site-autocomplete" novalidate @submit.prevent="openList" @keyup.esc="close">
        <div class="dialog-title">{{ t("search.title") }}</div>
        <input
            ref="search"
            v-model="query"
            class="form-input"
            type="search"
            :placeholder="t('catalogBrowse.searchHint')"
            :aria-label="t('search.title')"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck="false"
            maxlength="512"
            @keydown.down.prevent="focusItem(0)"
        />
        <SegmentedControl v-model="active" :options="searchOptions" :aria-label="t('search.title')" />
        <p v-if="degraded" role="status">{{ t("catalogBrowse.searchFallback") }}</p>
        <div v-if="failed" role="alert">
            {{ t("catalogBrowse.error") }} <button class="button" type="button" @click="retry">{{ t("learn.retry") }}</button>
        </div>
        <template v-else>
            <div ref="items" class="site-autocomplete__results" :aria-busy="loading" :aria-label="searchOptions.find((option) => option.value === active)?.label">
                <p v-if="loading" role="status">{{ t("learn.loading") }}</p>
                <template v-else-if="matches[active].length">
                    <RouterLink
                        v-for="(hit, index) in matches[active]"
                        :key="active + hit.id"
                        :to="{ name: active + '.show', params: { id: hit.slug } }"
                        @click="close"
                        @keydown.down.prevent="focusItem(index + 1)"
                        @keydown.up.prevent="focusItem(index - 1)"
                    >
                        <CatalogSearchHit :item="hit" :query="query" />
                    </RouterLink>
                </template>
                <p v-else role="status">{{ t(active === "cocktails" ? "cocktails-not-found" : "ingredients-not-found") }}</p>
            </div>
            <button class="button button--outline" type="submit">{{ t(active === "cocktails" ? "catalogBrowse.viewCocktails" : "catalogBrowse.viewIngredients") }} →</button>
        </template>
        <footer>
            <span>{{ t(enabled && !degraded ? "catalogBrowse.instant" : "catalogBrowse.basic") }}</span>
            <span><kbd>Esc</kbd> {{ t("ui.closeKey") }} <kbd>Ctrl+K</kbd> {{ t("ui.toggleKey") }}</span>
        </footer>
    </form>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef, watch } from "vue";
import { useRouter } from "vue-router";
import SegmentedControl from "@/components/SegmentedControl.vue";
import CatalogSearchHit from "./Search/CatalogSearchHit.vue";
import { titleRank, useCatalogSearch } from "@/composables/useCatalogSearch";
import { useBarLanguage } from "@/composables/useBarLanguage";

const emit = defineEmits<{ closeAutocomplete: [] }>();
const { t } = useBarLanguage();
const { query, matches, loading, failed, degraded, enabled, retry } = useCatalogSearch("all", 10);
const router = useRouter();
const search = useTemplateRef<HTMLInputElement>("search");
const items = useTemplateRef<HTMLElement>("items");
const active = ref<"cocktails" | "ingredients">("cocktails");
const searchOptions = computed(() => [
    { label: t("cocktail.cocktails") + " (" + matches.value.totals.cocktails + ")", value: "cocktails" as const },
    { label: t("ingredient.ingredients") + " (" + matches.value.totals.ingredients + ")", value: "ingredients" as const },
]);

function close() {
    emit("closeAutocomplete");
}

function openList() {
    router.push({ name: active.value, query: query.value.trim() ? { "filter[name]": query.value.trim() } : {} });
    close();
}

function focusItem(index: number) {
    if (index < 0) search.value?.focus();
    else items.value?.querySelectorAll("a")[index]?.focus();
}

onMounted(() => search.value?.focus());
watch(matches, (result) => {
    const needle = query.value.trim().toLowerCase();
    const cocktail = result.cocktails[0];
    const ingredient = result.ingredients[0];
    const recipeRank = cocktail ? titleRank(cocktail, needle) : -1;
    const ingredientRank = ingredient ? titleRank(ingredient, needle) : -1;
    if (recipeRank > ingredientRank) active.value = "cocktails";
    if (ingredientRank > recipeRank) active.value = "ingredients";
});
</script>

<style scoped>
.site-autocomplete {
    display: grid;
    gap: 0.7rem;
    min-width: 0;
}
.site-autocomplete .form-input {
    width: 100%;
}
.site-autocomplete__results {
    min-width: 0;
    max-height: 47dvh;
    overflow: auto;
}
.site-autocomplete__results > a {
    display: flex;
    gap: 0.5rem;
    padding: 0.58rem;
    text-decoration: none;
    border-bottom: 1px solid var(--line);
}

.site-autocomplete__results > a:is(:focus-visible, :hover) {
    background: var(--tint);
}
.site-autocomplete p {
    padding: 0.7rem;
    color: var(--muted);
    font-size: 0.9rem;
}
.site-autocomplete footer {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
    font-size: 0.8rem;
    color: var(--muted);
}
.site-autocomplete kbd {
    border: 1px solid var(--line);
    padding: 0.1rem 0.25rem;
    border-radius: 4px;
}
</style>
