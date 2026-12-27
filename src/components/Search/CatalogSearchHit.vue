<template>
    <div class="catalog-hit">
        <CocktailThumb v-if="'short_ingredients' in item" :cocktail="item" />
        <IngredientImage v-else size="small" :image-url="item.image_url" :color="item.color" />
        <div class="catalog-hit__content">
            <b>
                <template v-if="start >= 0">
                    {{ title.slice(0, start) }}<mark>{{ title.slice(start, start + query.trim().length) }}</mark
                    >{{ title.slice(start + query.trim().length) }}
                </template>
                <template v-else>{{ title }}</template>
            </b>
            <small v-if="summary">{{ summary }}</small>
        </div>
        <span v-if="'difficulty' in item && item.difficulty" class="catalog-hit__metric">{{ t("learn.d" + item.difficulty) }}</span>
        <span v-if="'strength' in item" class="catalog-hit__metric" :title="t('ABV')">
            {{ item.zh?.strength_unverified ? t("learn.unknown") : item.strength + "%" }}
        </span>
    </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import CocktailThumb from "@/components/Cocktail/CocktailThumb.vue";
import IngredientImage from "@/components/Ingredient/IngredientImage.vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import type { SearchResults } from "@/api/SearchResults";

const { item, query } = defineProps<{ item: SearchResults[keyof SearchResults]; query: string }>();
const { t, zh, name, term, shortNames, separator } = useBarLanguage();
const title = computed(() => name(item));
const start = computed(() => (query.trim() ? title.value.toLowerCase().indexOf(query.trim().toLowerCase()) : -1));
const summary = computed(() => {
    if ("short_ingredients" in item) {
        return shortNames(item).join(separator.value);
    }
    if (zh.value && item.zh?.category) return item.zh.category;
    return item.category
        ?.split(" > ")
        .map((title) => term(title, "categories"))
        .join(" › ");
});
</script>

<style scoped>
.catalog-hit {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex: 1;
    min-width: 0;
    width: 100%;
    color: var(--ink);
    text-align: left;
}

.catalog-hit__content {
    min-width: 0;
    flex: 1;
    line-height: 1.4;
}

.catalog-hit__content > * {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.catalog-hit__content mark {
    color: var(--copper);
    background: var(--tint);
}
.catalog-hit__content small {
    color: var(--muted);
    font-size: 0.8rem;
}
.catalog-hit__metric {
    color: var(--copper);
    flex-shrink: 0;
    font-size: 0.8rem;
}
.catalog-hit :deep(.cocktail-thumb) {
    width: 50px;
    height: 50px;
}
</style>
