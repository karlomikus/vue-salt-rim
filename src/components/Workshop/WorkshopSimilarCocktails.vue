<script setup lang="ts">
import { useI18n } from "vue-i18n";
import type { components } from "@/api/api";

type SimilarCocktail = NonNullable<components["schemas"]["CocktailWorkshopAnalysis"]["similar_cocktails"]>[number];

const { t } = useI18n();

const props = defineProps<{
    items: SimilarCocktail[];
    ingredientNames: Record<number, string>;
    isLoading: boolean;
}>();

const emit = defineEmits<{
    load: [cocktailId: number];
    linkParent: [item: SimilarCocktail];
}>();

function ingredientName(id: number | null | undefined): string {
    if (id == null) {
        return "?";
    }

    return props.ingredientNames[id] ?? `#${id}`;
}

function scorePercent(score: number | undefined): string {
    return Math.round((score ?? 0) * 100) + "%";
}
</script>

<template>
    <div class="workshop-similar">
        <p v-if="!isLoading && items.length === 0" class="workshop-similar__empty">{{ t("workshop.similar-empty") }}</p>
        <div v-for="item in items" :key="item.cocktail_id" class="workshop-similar__item block-container block-container--padded">
            <div class="workshop-similar__item__header">
                <strong>{{ item.name }}</strong>
                <span class="workshop-similar__item__score">{{ t("workshop.match") }} {{ scorePercent(item.score) }}</span>
            </div>
            <div class="workshop-similar__item__diffs">
                <span v-for="id in item.missing_from_draft" :key="'missing-' + id" class="workshop-similar__badge workshop-similar__badge--missing">+ {{ ingredientName(id) }}</span>
                <span v-for="id in item.extra_in_draft" :key="'extra-' + id" class="workshop-similar__badge workshop-similar__badge--extra">&minus; {{ ingredientName(id) }}</span>
            </div>
            <div class="workshop-similar__item__actions">
                <a href="#" @click.prevent="emit('load', item.cocktail_id ?? 0)">{{ t("workshop.load-into-workshop") }}</a>
                <a href="#" @click.prevent="emit('linkParent', item)">{{ t("workshop.link-as-parent") }}</a>
            </div>
        </div>
    </div>
</template>

<style scoped>
.workshop-similar__empty {
    color: var(--color-text-muted, #888);
    font-size: 0.9rem;
}

.workshop-similar__item {
    padding: 10px;
    margin-bottom: 8px;

    & .workshop-similar__item__header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
    }

    & .workshop-similar__item__score {
        font-size: 0.85rem;
        color: var(--color-text-muted, #888);
        white-space: nowrap;
    }

    & .workshop-similar__item__diffs {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        margin-top: 6px;
    }

    & .workshop-similar__item__actions {
        margin-top: 8px;
        display: flex;
        gap: 12px;
        font-size: 0.85rem;
    }
}

.workshop-similar__badge {
    font-size: 0.78rem;
    padding: 2px 8px;
    border-radius: 10px;

    &--missing {
        background: rgba(39, 174, 96, 0.15);
    }

    &--extra {
        background: rgba(192, 57, 43, 0.15);
    }
}
</style>
