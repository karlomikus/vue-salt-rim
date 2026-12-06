<template>
    <ListItemContainer :tag="link ? 'RouterLink' : 'div'" :to="to">
        <template #image>
            <IngredientImage :image-url="imageUrl ?? ingredient.image?.url ?? null" :color="ingredient.color" :size="size"></IngredientImage>
        </template>
        <template #content>
            <small v-if="subtitle ?? ingredient.category">{{ subtitle ?? ingredient.category }}</small>
            <h5 class="sr-list-item-title">{{ ingredient.name }}</h5>
            <slot></slot>
        </template>
    </ListItemContainer>
</template>

<script setup lang="ts">
import { computed } from "vue";
import ListItemContainer from "@/components/ListItemContainer.vue";
import IngredientImage from "@/components/Ingredient/IngredientImage.vue";
import type { components } from "@/api/api";

type IngredientBasic = components["schemas"]["IngredientBasic"];
type IngredientImageSize = "default" | "small";

const { ingredient, link = true, subtitle = null, imageUrl = null, size = "small" } = defineProps<{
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
</script>

<style scoped>
small {
    display: block;
    font-size: 0.75rem;
    color: var(--clr-gray-600);
}
</style>
