<template>
    <component :is="link ? 'RouterLink' : 'div'" class="ingredient-list-item" :class="{ 'ingredient-list-item--link': link }" :to="to">
        <div class="ingredient-list-item__image">
            <IngredientImage :image-url="resolvedImageUrl" :color="ingredient.color" :size="size"></IngredientImage>
        </div>
        <div class="ingredient-list-item__content">
            <small v-if="resolvedSubtitle" class="ingredient-list-item__subtitle">{{ resolvedSubtitle }}</small>
            <h5 class="ingredient-list-item__title">{{ name(ingredient) }}</h5>
            <slot></slot>
        </div>
    </component>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import IngredientImage from "@/components/Ingredient/IngredientImage.vue";
import type { components } from "@/api/api";

type IngredientBasic = components["schemas"]["IngredientBasic"];
type IngredientImageSize = "default" | "small";

const {
    ingredient,
    link = true,
    subtitle = null,
    imageUrl = null,
    size = "small",
} = defineProps<{
    ingredient: IngredientBasic;
    link?: boolean;
    subtitle?: string | null;
    /** Overrides the image from the ingredient resource, e.g. for resources that keep images in an `images` array. */
    imageUrl?: string | null;
    size?: IngredientImageSize;
}>();

const to = computed(() => {
    if (!link) {
        return undefined;
    }

    return { name: "ingredients.show", params: { id: ingredient.slug } };
});

const { zh, name, categoryPath } = useBarLanguage();
const resolvedSubtitle = computed(() => {
    if (subtitle) return categoryPath(subtitle);
    if (zh.value && ingredient.zh?.category) return ingredient.zh.category;
    return ingredient.category ? categoryPath(ingredient.category) : null;
});

const resolvedImageUrl = computed(() => imageUrl ?? ingredient.image?.url ?? null);
</script>

<style scoped>
.ingredient-list-item {
    background: var(--clr-gray-50);
    border-bottom: 1px solid var(--clr-accent-200);
    border-top: 2px solid #fff;
    border-radius: var(--radius-2);
    box-shadow: var(--shadow-elevation-medium);
    padding: var(--gap-size-3);
    display: flex;
    flex-direction: row;
    gap: var(--gap-size-2);
    text-decoration: none;

    .dark-theme & {
        background: var(--clr-gray-800);
        border-bottom: 1px solid var(--clr-gray-900);
        border-top: 1px solid var(--clr-gray-650);
        box-shadow: var(--shadow-elevation-medium-dark);
    }
}

@media (hover: hover) and (pointer: fine) {
    .ingredient-list-item--link:hover {
        background: rgba(255, 255, 255, 0.8);

        .dark-theme & {
            background: var(--clr-gray-700);
            border-top-color: var(--clr-gray-600);
        }
    }
}

.ingredient-list-item__image {
    flex-shrink: 0;
}

.ingredient-list-item__content {
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-1);
}

.ingredient-list-item__subtitle {
    display: block;
    font-size: 0.75rem;
    color: var(--clr-gray-700);

    .dark-theme & {
        color: var(--clr-gray-400);
    }
}

.ingredient-list-item__title {
    font-size: 1.25em;
    font-family: var(--font-heading);
    font-weight: var(--fw-bold);
    line-height: 1.2;
}

.ingredient-list-item__content :deep(p) {
    color: var(--clr-gray-600);
    font-size: 0.85em;
    line-height: 1.3;

    .dark-theme & {
        color: var(--clr-gray-400);
    }
}
</style>
