<template>
    <div class="cocktail-ingredient-share" itemprop="recipeIngredient" :content="name + ' - ' + amount">
        <div class="cocktail-ingredient-share__ingredient-name">
            <span
                >{{ name }} <template v-if="cocktailIngredient.optional">({{ $t("optional") }})</template></span
            >
            <span v-if="cocktailIngredient.substitutes && cocktailIngredient.substitutes.length > 0" class="cocktail-ingredient-share__ingredient-substitutes">
                {{ $t("substitutes") }}: {{ substitutes }}
            </span>
        </div>
        <div class="cocktail-ingredient-share__ingredient-amount">{{ amount }}</div>
    </div>
</template>

<script setup lang="ts">
import {useBarLanguage} from "@/composables/useBarLanguage";
const { name: localName, ingredientNote, measured }=useBarLanguage();
import { computed } from "vue";
import type { components } from "@/api/api";

type CocktailIngredient = components["schemas"]["CocktailIngredient"];

const {
    cocktailIngredient,zhNote,
    scaleFactor = 1,
    units = "ml",
} = defineProps<{
    cocktailIngredient: CocktailIngredient;
    zhNote?:string;
    scaleFactor: number;
    units: string;
}>();

const name = computed(() => {
    let name = localName(cocktailIngredient.ingredient);
    const note = ingredientNote(cocktailIngredient.note, zhNote);
    if (note) {
        name += ` · ${note}`;
    }

    return name;
});

const amount = computed(() => {
    return measured(cocktailIngredient, units, scaleFactor);
});

const substitutes = computed(() => {
    if (!cocktailIngredient.substitutes || cocktailIngredient.substitutes.length === 0) {
        return null;
    }

    return cocktailIngredient.substitutes
        .map((sub) => {
            return (localName(sub.ingredient) + " " + measured(sub, units, scaleFactor)).trim();
        })
        .join(", ");
});
</script>

<style scoped>
.cocktail-ingredient-share {
    padding: var(--gap-size-1) 0;
    border-bottom: 1px dotted var(--clr-gray-300);
    margin-bottom: var(--gap-size-1);
    display: flex;
}

.cocktail-ingredient-share__ingredient-name {
    display: flex;
    flex-direction: column;
}

.cocktail-ingredient-share__ingredient-substitutes {
    font-size: 0.75rem;
    color: var(--clr-gray-500);
}

.cocktail-ingredient-share__ingredient-amount {
    font-weight: var(--fw-bold);
    margin-left: auto;
    flex-shrink: 0;
    text-align: right;
}
</style>
