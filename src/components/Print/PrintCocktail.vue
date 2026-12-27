<template>
    <div class="cocktail-print-container">
        <div class="print-first-row">
            <div v-if="cocktail.images.length > 0" class="cocktail-print-image">
                <img :src="cocktail.images[0].url" :alt="cocktail.images[0].copyright ?? ''" />
                <span v-if="cocktail.images[0].copyright">© {{ cocktail.images[0].copyright }}</span>
            </div>
            <div class="cocktail-main-info">
                <h1>{{ cocktail.name }}</h1>
                <template v-if="cocktail.description">
                    <h2>{{ $t("description") }}:</h2>
                    <div v-html="parsedDescription"></div>
                </template>
            </div>
        </div>
        <div class="print-second-row">
            <div class="print-ingredients">
                <p v-if="targetVolumeToScaleTo" class="print-ingredients-batch">
                    {{ $t('ui.batch') }} {{ targetVolumeToScaleTo }} {{ units }} ({{ targetVolumeDilution }}{{ $t('ui.diluted') }}
                    <template v-if="waterDilution">
                        <br />
                        {{ $t("target-volume-dilution-help", { total: waterDilution + " " + units }) }}
                    </template>
                </p>
                <h2>{{ $t("ingredient.ingredients") }}:</h2>
                <ul>
                    <li v-for="(ingredient, index) in cocktail.ingredients" :key="index">
                        <div class="cocktail-ingredient-share" itemprop="recipeIngredient" :content="ingredient.name + ' - ' + ingredientAmount(ingredient)">
                            <div class="cocktail-ingredient-share__ingredient-name">
                                <span
                                    >{{ ingredient.name }}<template v-if="ingredient.optional"> ({{ $t("optional") }})</template></span
                                >
                                <span v-if="ingredient.substitutes.length > 0" class="cocktail-ingredient-share__ingredient-substitutes">
                                    {{ $t("substitutes") }}: {{ substitutes(ingredient) }}
                                </span>
                            </div>
                            <div class="cocktail-ingredient-share__ingredient-amount">{{ ingredientAmount(ingredient) }}</div>
                        </div>
                    </li>
                </ul>
            </div>
            <div class="print-instructions">
                <h2>{{ $t("instructions") }}:</h2>
                <div v-html="parsedInstructions"></div>
                <template v-if="cocktail.garnish">
                    <h2>{{ $t("garnish") }}:</h2>
                    <div v-html="parsedGarnish"></div>
                </template>
            </div>
        </div>
        <div class="cocktail-print-footer">{{ $t('ui.generatedBy') }}</div>
    </div>
</template>

<script setup lang="ts">
import { useBarLanguage } from "@/composables/useBarLanguage";
const { measured } = useBarLanguage();
import { computed } from "vue";
import { micromark } from "micromark";
import type { CocktailPrintModel, CocktailPrintIngredient } from "./types";

const props = withDefaults(
    defineProps<{
        cocktail: CocktailPrintModel;
        units?: string;
        scaleFactor?: number;
        targetVolumeToScaleTo?: number | null;
        targetVolumeDilution?: number;
        waterDilution?: number | null;
    }>(),
    {
        units: "ml",
        scaleFactor: 1,
        targetVolumeToScaleTo: null,
        targetVolumeDilution: 0,
        waterDilution: null,
    },
);

const parsedDescription = computed(() => {
    if (!props.cocktail.description) {
        return null;
    }
    return micromark(props.cocktail.description);
});

const parsedInstructions = computed(() => {
    if (!props.cocktail.instructions) {
        return null;
    }
    return micromark(props.cocktail.instructions);
});

const parsedGarnish = computed(() => {
    if (!props.cocktail.garnish) {
        return null;
    }
    return micromark(props.cocktail.garnish);
});

function ingredientAmount(ing: CocktailPrintIngredient): string {
    return measured({ amount: ing.amount, amount_max: ing.amount_max, units: ing.units }, props.units, props.scaleFactor);
}

function substitutes(ing: CocktailPrintIngredient): string {
    return ing.substitutes
        .map((sub) => `${sub.name} ${measured({ amount: sub.amount, amount_max: sub.amount_max, units: sub.units }, props.units, props.scaleFactor)}`.trim())
        .join(", ");
}
</script>

<style>
.cocktail-print-container {
    color: #000;
    font-size: 0.7rem;
    border: 1px dotted #000;
    padding: 10px;
    background-color: #fff;
    margin: 20px auto;
}

.print-first-row {
    display: grid;
    grid-template-columns: 1fr 2fr;
}

h1 {
    border-bottom: 3px double #333;
    text-align: center;
    font-family: var(--font-heading);
    font-size: 1.5rem;
}

h2 {
    font-size: 0.8rem;
    font-weight: var(--fw-bold);
}

ul,
ol {
    padding-left: 15px;
}

.print-instructions :deep(ol) {
    padding-left: 15px;
}

.print-second-row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    column-gap: 30px;
    border-top: 3px double #333;
    margin-top: 15px;
    padding-top: 15px;
}

.print-ingredients {
    border: 1px solid #333;
    padding: 10px;
}

.print-ingredients ul {
    list-style: none;
    padding: 0;
}

.cocktail-print-image {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-direction: column;
}

.cocktail-print-image img {
    padding: 10px;
    padding-bottom: 2px;
    max-height: 300px;
    max-width: 300px;
    display: block;
}

.cocktail-print-footer {
    text-align: center;
    font-size: 0.45rem;
    margin-top: 10px;
}

.print-ingredients-batch {
    border: 1px dashed #000;
    padding: 10px;
}

.cocktail-ingredient-share {
    padding: var(--gap-size-1, 4px) 0;
    border-bottom: 1px dotted var(--clr-gray-300, #ccc);
    margin-bottom: var(--gap-size-1, 4px);
    display: flex;
}

.cocktail-ingredient-share__ingredient-name {
    display: flex;
    flex-direction: column;
}

.cocktail-ingredient-share__ingredient-substitutes {
    font-size: 0.5rem;
    color: var(--clr-gray-500, #666);
}

.cocktail-ingredient-share__ingredient-amount {
    font-weight: var(--fw-bold);
    margin-left: auto;
    flex-shrink: 0;
    text-align: right;
}
</style>
