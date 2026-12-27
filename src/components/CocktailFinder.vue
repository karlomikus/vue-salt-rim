<template>
    <div class="cocktail-finder">
        <div class="dialog-title">{{ t("cocktail.cocktails") }}</div>
        <input
            ref="search"
            v-model="query"
            type="search"
            class="form-input cocktail-finder__search-input"
            :placeholder="t('catalogBrowse.nameSearch')"
            :aria-label="t('placeholder.search-cocktails')"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            maxlength="512"
            spellcheck="false"
            @keydown.enter.prevent
        />
        <p v-if="degraded" role="status">{{ t("catalogBrowse.searchFallback") }}</p>
        <p v-if="loading" role="status">{{ t("learn.loading") }}</p>
        <div v-else-if="failed" role="alert">
            {{ t("catalogBrowse.error") }}
            <button class="button" type="button" @click="retry">{{ t("learn.retry") }}</button>
        </div>
        <div v-else class="cocktail-finder__hits">
            <p v-if="!matches.cocktails.length">{{ t("cocktails-not-found") }}</p>
            <button v-for="item in matches.cocktails" :key="item.id" type="button" class="cocktail-finder__option" @click="emit('cocktailSelected', item)">
                <CatalogSearchHit :item="item" :query="query" />
            </button>
        </div>
        <div class="dialog-actions">
            <button type="button" class="button button--dark" @click="emit('closed')">{{ t("close") }}</button>
        </div>
    </div>
</template>

<script setup lang="ts">
import { onMounted, useTemplateRef } from "vue";
import type { SearchResults } from "@/api/SearchResults";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { useCatalogSearch } from "@/composables/useCatalogSearch";
import CatalogSearchHit from "./Search/CatalogSearchHit.vue";

const { initialQuery = null, maxHits = 10 } = defineProps<{ initialQuery?: string | null; maxHits?: number }>();
const emit = defineEmits<{ cocktailSelected: [item: SearchResults["cocktail"]]; closed: [] }>();
const { t } = useBarLanguage();
const { query, matches, loading, failed, degraded, retry } = useCatalogSearch("cocktails", maxHits, initialQuery);
const search = useTemplateRef<HTMLInputElement>("search");
onMounted(() => search.value?.focus());
</script>

<style scoped>
.cocktail-finder__search-input {
    width: 100%;
    margin-bottom: 0.5rem;
}
.cocktail-finder__hits {
    max-height: 55dvh;
    overflow: auto;
}
.cocktail-finder__option {
    display: flex;
    width: 100%;
    padding: 0.55rem;
    font: inherit;
    border: 0;
    border-bottom: 1px solid var(--line);
    background: transparent;
    cursor: pointer;
}
.cocktail-finder__option:is(:hover, :focus-visible) {
    background: var(--tint);
}
.cocktail-finder p {
    margin: 0.5rem 0;
    font-size: 0.86rem;
    color: var(--muted);
}
</style>
