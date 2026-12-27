<template>
    <div class="ingredient-cocktails block-container block-container--padded">
        <div class="ingredient-cocktails__header">
            <div>
                <h2 class="block-container__title">{{ t("ingredient.cocktails-with", { name: ingredientName }) }}</h2>
                <p>
                    <i18n-t scope="global" keypath="ingredient.used-in">
                        <template #count
                            ><strong>{{ cocktailsCount }}</strong></template
                        >
                        <template v-if="cocktailsAsSubstituteCount > 0" #substituteCount>
                            <strong>{{ t("ingredient.used-in-substitutes", { total: cocktailsAsSubstituteCount }) }}</strong>
                        </template>
                    </i18n-t>
                    {{ t("ingredient.you-can-make", { count: makeableTotal }) }}
                </p>
            </div>
        </div>
        <div v-if="pairs.length && !isLoading" class="expand stack-sm" style="margin-bottom: 1rem">
            <div class="row">
                <strong>{{ t("learn.pairings") }}</strong>
                <RouterLink v-for="m in pairs" :key="m.id" :to="{ name: 'ingredients.show', params: { id: m.id } }" class="tag">{{ m.label }} · {{ m.count }}</RouterLink>
            </div>
            <small>{{ t("learn.pairingInfo") }}</small>
        </div>
        <OverlayLoader v-if="isLoading" />
        <div v-else-if="cocktails.length > 0" class="ingredient-cocktails__grid">
            <RouterLink v-for="cocktail in cocktails" :key="cocktail.id" class="ingredient-cocktails__cocktail" :to="{ name: 'cocktails.show', params: { id: cocktail.slug } }">
                <div class="ingredient-cocktails__cocktail__image">
                    <img :src="cocktailImage(cocktail)" :alt="name(cocktail)" />
                </div>
                <h3>{{ name(cocktail) }}</h3>
                <p v-if="cocktailIngredients(cocktail).length">
                    {{ cocktailIngredients(cocktail).join(zh ? "、" : ", ") }}
                </p>
            </RouterLink>
        </div>
        <RouterLink
            v-if="cocktailsTotal > 0"
            class="ingredient-cocktails__see-all"
            :to="{
                name: 'cocktails',
                query: {
                    'filter[ingredient_id]': ingredientId,
                },
            }"
        >
            {{ t("ingredient.see-all", { total: cocktailsTotal }) }} →
        </RouterLink>
        <p v-else class="ingredient-cocktails__empty">
            {{ t("ingredient.no-cocktails-with") }}
        </p>
    </div>
</template>

<script setup lang="ts">
import { useBarLanguage } from "@/composables/useBarLanguage";
import { computed, watch, withDefaults } from "vue";
import BarAssistantClient from "@/api/BarAssistantClient";
import OverlayLoader from "@/components/OverlayLoader.vue";
import { useIngredientCocktails } from "@/composables/ingredient/useIngredientCocktails";

const props = withDefaults(
    defineProps<{
        ingredientId: number;
        ingredientName: string;
        inBarShelf?: boolean;
        maxCocktails?: number;
        cocktailsCount?: number;
        cocktailsAsSubstituteCount?: number;
    }>(),
    {
        inBarShelf: undefined,
        maxCocktails: 6,
        cocktailsCount: 0,
        cocktailsAsSubstituteCount: 0,
    },
);

const { name, zh, t } = useBarLanguage();
const { cocktails, cocktailsTotal, makeableTotal, isLoading, refresh } = useIngredientCocktails();

const pairs = computed(() => {
    const counts = new Map<number, { id: number; label: string; count: number }>();
    for (const c of cocktails.value) {
        const seen = new Set<number>();
        for (const row of c.ingredients ?? []) {
            const ing = row.ingredient;
            if (ing.id === props.ingredientId || seen.has(ing.id)) continue;
            seen.add(ing.id);
            const prior = counts.get(ing.id);
            counts.set(ing.id, { id: ing.id, label: name(ing), count: (prior?.count ?? 0) + 1 });
        }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 6);
});

function cocktailImage(cocktail: {
    images?: readonly {
        id: number;
        thumb_url?: string | null;
        url?: string | null;
    }[];
}) {
    const image = cocktail.images?.[0];

    if (!image) {
        return "/no-cocktail.jpg";
    }

    if (image.thumb_url) {
        return image.thumb_url.startsWith("http") ? image.thumb_url : `${window.srConfig.API_URL}${image.thumb_url}`;
    }

    if (image.url) {
        return image.url.startsWith("http") ? image.url : `${window.srConfig.API_URL}${image.url}`;
    }

    return BarAssistantClient.getImageThumbUrl(image.id);
}

function cocktailIngredients(cocktail: {
    ingredients?: readonly {
        ingredient: {
            name: string;
        };
    }[];
}) {
    return (cocktail.ingredients ?? []).slice(0, 3).map((item) => name(item.ingredient));
}

watch(
    () => [props.ingredientId, props.maxCocktails, props.inBarShelf],
    () => refresh(props.ingredientId, props.maxCocktails),
    { immediate: true },
);
</script>

<style scoped>
.ingredient-cocktails__header {
    margin-bottom: var(--gap-size-2);
}

.ingredient-cocktails__header .block-container__title {
    margin-bottom: 0.25rem;
}

.ingredient-cocktails__grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: var(--gap-size-2);
}

.ingredient-cocktails__cocktail {
    min-width: 0;
    color: inherit;
    text-decoration: none;
}

.ingredient-cocktails__cocktail__image {
    aspect-ratio: 4 / 3;
    overflow: hidden;
    border-radius: var(--radius-2);
    background: var(--clr-gray-100);
}

.dark-theme .ingredient-cocktails__cocktail__image {
    background: var(--clr-gray-800);
}

.ingredient-cocktails__cocktail__image img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
}

.ingredient-cocktails__cocktail h3 {
    margin: var(--gap-size-1) 0 0;
    line-height: 1.2;
    font-family: var(--font-heading);
    font-weight: var(--fw-bold);
}

.ingredient-cocktails__cocktail p {
    margin: 0.25rem 0 0;
    color: var(--clr-gray-600);
    font-size: 0.75rem;
    line-height: 1.2;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.ingredient-cocktails__see-all {
    display: block;
    text-align: right;
}

.dark-theme .ingredient-cocktails__cocktail p {
    color: var(--clr-gray-300);
}

.ingredient-cocktails__cocktail:hover h3 {
    color: var(--clr-link-color-hover);
}

.ingredient-cocktails__empty {
    margin: 0;
    color: var(--clr-gray-600);
}

.dark-theme .ingredient-cocktails__empty {
    color: var(--clr-gray-300);
}

@media (max-width: 900px) {
    .ingredient-cocktails__grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
    }
}

@media (max-width: 600px) {
    .ingredient-cocktails__header {
        flex-direction: column;
        gap: var(--gap-size-1);
    }

    .ingredient-cocktails__grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}
</style>
