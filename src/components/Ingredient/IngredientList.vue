<template>
    <div class="ingredient-list">
        <template v-for="ingredient in ingredients" :key="ingredient.id">
            <slot name="item" :ingredient="ingredient">
                <IngredientListItem :ingredient="ingredient" :link="link" :subtitle="subtitle" :image-url="imageUrl" :size="size">
                    <slot name="content" :ingredient="ingredient"></slot>
                </IngredientListItem>
            </slot>
        </template>
    </div>
</template>

<script setup lang="ts" generic="T extends components['schemas']['IngredientBasic']">
import IngredientListItem from "@/components/Ingredient/IngredientListItem.vue";
import type { components } from "@/api/api";

type IngredientImageSize = "default" | "small";

withDefaults(
    defineProps<{
        ingredients: T[];
        link?: boolean;
        subtitle?: string | null;
        imageUrl?: string | null;
        size?: IngredientImageSize;
    }>(),
    {
        link: true,
        subtitle: null,
        imageUrl: null,
        size: "small",
    }
);

defineSlots<{
    item?: (slotProps: { ingredient: T }) => any;
    content?: (slotProps: { ingredient: T }) => any;
}>();
</script>

<style scoped>
.ingredient-list {
    display: flex;
    flex-direction: column;
}
</style>
