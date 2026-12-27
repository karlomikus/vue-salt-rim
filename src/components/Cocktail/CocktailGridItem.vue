<template>
    <RouterLink class="cocktail-grid-item" :to="{ name: 'cocktails.show', params: { id: cocktail.slug } }">
        <div class="cocktail-grid-item__graphic">
            <div class="cocktail-grid-item__badges">
                <div v-if="cocktail.is_favorited" class="cocktail-badge" :title="$t('is_favorited')">
                    <IconFavorite></IconFavorite>
                </div>
                <div v-if="cocktail.in_bar_shelf" class="cocktail-badge" :title="$t('in_bar_shelf')">
                    <IconBarShelf></IconBarShelf>
                </div>
                <div v-if="cocktail.public_id" class="cocktail-badge" :title="$t('is_public')">
                    <IconPublicLink></IconPublicLink>
                </div>
            </div>
            <div v-if="cocktail.difficulty" class="cocktail-grid-item__difficulty">{{ t("learn.d" + cocktail.difficulty) }}</div>
            <img
                class="cocktail-grid-item__graphic__image"
                :key="mainCocktailImageUrl"
                :src="mainCocktailImageUrl"
                :style="{ backgroundImage: placeholderImage }"
                :alt="name(cocktail)"
                loading="lazy"
                decoding="async"
                @error="onImageError"
            />
        </div>
        <div class="block-container cocktail-grid-item__content">
            <h2 class="cocktail-grid-item__title sr-grid-title">{{ name(cocktail) }}</h2>
            <p v-if="technique || cocktail.abv != null" class="cocktail-grid-item__summary">
                <span v-if="technique">{{ tech(technique) }}</span>
                <span v-if="cocktail.abv != null" :title="t('ABV')">{{ cocktail.abv }}%</span>
            </p>
            <div class="cocktail-grid-item__rating" v-if="cocktail.rating">
                <CocktailRating :user-rating="cocktail.rating.user" :average-rating="cocktail.rating.average" />
            </div>
            <p v-if="shortIngredients.length > 0" class="cocktail-grid-item__ingredients">{{ shortIngredients.join(separator) }}</p>
            <ul class="cocktail-tags" v-if="tags.length > 0" :title="tags.join(separator)">
                <li v-for="tag in tags.slice(0, maxTags)" :key="tag" class="chip">{{ tag }}</li>
            </ul>
        </div>
    </RouterLink>
</template>

<script setup lang="ts">
import BarAssistantClient from "@/api/BarAssistantClient";
import { thumbHashToDataURL } from "thumbhash";
import { useBarLanguage } from "@/composables/useBarLanguage";
import CocktailRating from "./CocktailRating.vue";
import IconFavorite from "../Icons/IconFavorite.vue";
import IconBarShelf from "../Icons/IconBarShelf.vue";
import IconPublicLink from "../Icons/IconPublicLink.vue";
import type { components } from "@/api/api";
import { computed } from "vue";

type Cocktail = components["schemas"]["Cocktail"];

const props = defineProps<{
    cocktail: Cocktail;
}>();
const maxTags = 3;
const maxIngredients = 3;
const { t, name, term, flavor, tech, separator } = useBarLanguage();
const technique = computed(() => {
    const skills = props.cocktail.techniques;
    return ["reverseDryShake", "dryShake", "blend", "layer", "muddle", "shake", "build", "stir"].find((id) => skills.includes(id)) ?? skills[0];
});
const tags = computed(() => {
    const flavors = props.cocktail.flavors.map(flavor);
    const original = props.cocktail.tags?.map((tag) => term(tag.name, "tags")) ?? [];
    return [...new Set([...flavors.slice(0, 2), ...original, ...flavors.slice(2)])];
});

const mainImage = computed(() => {
    const images = props.cocktail.images ?? [];

    // Copy before sort: mutating the prop's array reorders parent-owned state
    return [...images].sort((a, b) => a.sort - b.sort)[0];
});

const placeholderImage = computed(() => {
    if (mainImage.value && mainImage.value.placeholder_hash) {
        try {
            return "url(" + thumbHashToDataURL(Uint8Array.from(atob(mainImage.value.placeholder_hash), (c) => c.charCodeAt(0))) + ")";
        } catch {
            // Corrupt hash from an import must not crash the grid render
        }
    }

    return undefined;
});

function onImageError(e: Event) {
    const img = e.target as HTMLImageElement;

    // Deleted file or dead thumb URL: fall back once, never loop
    if (img.dataset.errorFallback) {
        return;
    }
    img.dataset.errorFallback = "1";
    img.src = "/no-cocktail.jpg";
}

const mainCocktailImageUrl = computed(() => {
    if (mainImage.value) {
        return BarAssistantClient.getImageThumbUrl(mainImage.value.id);
    }

    return "/no-cocktail.jpg";
});

const shortIngredients = computed(() => {
    // Guard against a missing ingredient relation (e.g. deleted ingredient):
    // an unguarded i.ingredient.name crashes the whole grid render.
    const ingredients = props.cocktail.ingredients?.flatMap((line) => (line.ingredient ? [name(line.ingredient)] : [])) ?? [];

    if (ingredients.length <= maxIngredients) {
        return ingredients;
    }

    return [...ingredients.slice(0, maxIngredients), t("n-more", { n: ingredients.length - maxIngredients })];
});
</script>
<style scoped>
.cocktail-grid-item {
    --_image-size: 325px;
    --_clr-content: var(--clr-gray-700);
    min-width: 0;
    overflow-wrap: anywhere;
    text-align: center;
    border-width: 3px;
    cursor: pointer;
    text-decoration: none;
    display: flex;
    flex-direction: column;
}

.cocktail-grid-item:focus-visible {
    outline: 2px solid var(--clr-accent-500);
    outline-offset: 3px;
}

.cocktail-grid-item:hover .block-container {
    border-bottom-color: var(--clr-accent-500);
}

.dark-theme .cocktail-grid-item {
    --_clr-content: var(--clr-gray-400);
}

.cocktail-grid-item__title {
    text-wrap: balance;
}

.cocktail-grid-item__content {
    padding: 1.5rem;
    border-radius: var(--radius-3);
    margin-top: -2.25rem;
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-2);
}

.cocktail-grid-item:hover .cocktail-grid-item__title {
    color: var(--clr-link-color-hover);
}

.cocktail-grid-item__summary {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    column-gap: var(--gap-size-2);
    color: var(--_clr-content);
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
}

.cocktail-grid-item__ingredients {
    color: var(--_clr-content);
    font-size: 0.85rem;
}

.cocktail-grid-item__graphic {
    position: relative;
    isolation: isolate;
}

.cocktail-grid-item__graphic img {
    width: 100%;
    height: var(--_image-size);
    border-top-left-radius: var(--radius-3);
    border-top-right-radius: var(--radius-3);
    object-fit: cover;
    background-size: cover;
}

.cocktail-tags {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    list-style: none;
    padding: 0;
    gap: var(--gap-size-1);
}

.cocktail-grid-item__difficulty {
    position: absolute;
    top: 0.5rem;
    right: 0.5rem;
    padding: 0.15rem 0.45rem;
    border-radius: var(--radius-1);
    color: white;
    background-color: rgb(0 0 0 / 65%);
    font-size: 0.75rem;
    z-index: 1;
}

.cocktail-grid-item__badges {
    position: absolute;
    top: 0.5rem;
    left: 0.5rem;
    display: flex;
    gap: var(--gap-size-1);
    z-index: 1;
}

.cocktail-badge {
    background-color: rgba(0, 0, 0, 0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    border-radius: var(--radius-round);
}

.cocktail-badge svg {
    fill: rgba(255, 255, 255, 0.9);
    width: 16px;
    height: 16px;
}

@media (max-width: 545px) {
    .cocktail-grid-item {
        --_image-size: 250px;
    }

    /* 140px cards: the default grid-title size makes short words snap mid-word */
    .cocktail-grid-item__title {
        font-size: 1em;
    }

    .cocktail-grid-item__content {
        padding: var(--gap-size-3);
        border-radius: var(--radius-2);
        gap: var(--gap-size-1);
    }

    .cocktail-grid-item__graphic img {
        border-top-left-radius: var(--radius-2);
        border-top-right-radius: var(--radius-2);
    }

    .cocktail-grid-item__difficulty {
        top: auto;
        bottom: 3rem;
    }

    .cocktail-grid-item__summary {
        font-size: 0.75rem;
    }

    .cocktail-tags .chip {
        padding: 1px 5px;
        font-size: 0.65rem;
    }
}
</style>
