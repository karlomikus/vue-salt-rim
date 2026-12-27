<template>
    <div class="block-container block-container--hover ingredient-grid-item">
        <div class="ingredient-grid-item__header">
            <IngredientImage :image-url="defaultImage" :color="localIngredient.color" size="small"></IngredientImage>
            <RouterLink class="ingredient-grid-item__title sr-grid-title" :to="{ name: 'ingredients.show', params: { id: localIngredient.slug } }">
                <small v-if="category">{{ category }}</small>
                {{ name(localIngredient) }}
            </RouterLink>
            <span class="ingredient-grid-item__strength" :title="localIngredient.zh?.strength_unverified ? t('learn.unknownStrength') : t('ABV')">
                {{ localIngredient.zh?.strength_unverified ? t("catalogBrowse.unknownStrength") : localIngredient.strength + "%" }}
            </span>
        </div>
        <div class="ingredient-grid-item__content">
            <p v-if="cleanDescription">{{ cleanDescription }}</p>
            <p v-if="localIngredient.zh?.flavor?.length" class="ingredient-grid-item__flavors">{{ localIngredient.zh.flavor.slice(0, 3).map(flavor).join(" · ") }}</p>
            <template v-if="showBarShelf">
                <ToggleIngredientBarShelf
                    v-if="localIngredient.in_bar_shelf !== undefined"
                    :ingredient="localIngredient"
                    v-model="localIngredient.in_bar_shelf"
                ></ToggleIngredientBarShelf>
                &middot;
            </template>
            <ToggleIngredientShoppingCart
                v-if="localIngredient.in_shopping_list !== undefined"
                :ingredient="localIngredient"
                v-model="localIngredient.in_shopping_list"
            ></ToggleIngredientShoppingCart>
        </div>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import IngredientImage from "./IngredientImage.vue";
import removeMd from "remove-markdown";
import ToggleIngredientShoppingCart from "@/components/ToggleIngredientShoppingCart.vue";
import ToggleIngredientBarShelf from "@/components/ToggleIngredientBarShelf.vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import AppState from "@/AppState";
import type { components } from "@/api/api";

type Ingredient = components["schemas"]["Ingredient"];

const props = defineProps<{
    ingredient: Ingredient;
}>();

const { t, name, flavor, text: localizedText, categoryName } = useBarLanguage();
const localIngredient = ref<Ingredient>(props.ingredient);

const showBarShelf = computed(() => {
    const appState = new AppState();

    return appState.isAdmin();
});

const category = computed(() => categoryName(localIngredient.value));
const cleanDescription = computed(() => {
    const description = localizedText(localIngredient.value, "description");
    if (!description) {
        return "";
    }

    const text = removeMd(description);

    return text.length > 100 ? text.substring(0, 100) + "..." : text;
});

const defaultImage = computed(() => {
    if (!localIngredient.value.images || localIngredient.value.images.length === 0) {
        return null;
    }

    return localIngredient.value.images[0]?.url ?? null;
});
</script>

<style scoped>
.ingredient-grid-item {
    width: 100%;
    min-width: 0;
    overflow-wrap: anywhere;
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-3);
    padding: var(--gap-size-3);
}

.ingredient-grid-item__header {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: var(--gap-size-2);
}

.ingredient-grid-item__image {
    margin-right: var(--gap-size-3);
}

.ingredient-grid-item__title {
    text-decoration: none;
}

.ingredient-grid-item__strength {
    margin-left: auto;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}

.ingredient-grid-item__flavors {
    margin: .45rem 0;
    font-size: .9rem;
}

.ingredient-grid-item__title small {
    display: block;
    font-size: 0.7rem;
    color: var(--clr-gray-700);
    font-family: var(--font-primary);

    .dark-theme & {
        color: var(--clr-gray-400);
    }
}

.ingredient-grid-item__content p {
    text-wrap: balance;
    color: var(--clr-gray-700);
}

.dark-theme .ingredient-grid-item__content p {
    color: var(--clr-gray-400);
}
</style>
