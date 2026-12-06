<template>
    <ListItemContainer :tag="link ? 'RouterLink' : 'div'" :to="to">
        <template v-if="ingredient.image" #image>
            <IngredientImage :image-url="ingredient.image.url ?? null" :color="ingredient.color" size="small"></IngredientImage>
        </template>
        <template #content>
            <small v-if="ingredient.category">{{ ingredient.category }}</small>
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

const { ingredient, link = true } = defineProps<{
    ingredient: IngredientBasic;
    link?: boolean;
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
