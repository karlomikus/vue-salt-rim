<template>
    <RouterLink class="cocktail-grid-item" :to="{ name: 'cocktails.show', params: { id: cocktail.slug } }" ref="observeElement">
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
            <img
                class="cocktail-grid-item__graphic__image"
                :data-img-src="mainCocktailImageUrl"
                :src="placeholderImage"
                :alt="cocktail.name"
                @error="onImageError"
            />
        </div>
        <div class="block-container cocktail-grid-item__content">
            <h2 class="cocktail-grid-item__title sr-grid-title">{{ cocktail.name }}</h2>
            <div class="cocktail-grid-item__rating" v-if="cocktail.rating">
                <CocktailRating :user-rating="cocktail.rating.user" :average-rating="cocktail.rating.average" />
            </div>
            <p v-if="shortIngredients.length > 0" class="cocktail-grid-item__ingredients">{{ shortIngredients.join(", ") }}</p>
            <ul class="cocktail-tags" v-if="cocktail.tags && cocktail.tags.length > 0">
                <li v-for="tag in cocktail.tags.slice(0, maxTags)" :key="tag.id" class="chip">{{ tag.name }}</li>
                <li v-if="cocktail.tags.length - maxTags > 0" class="chip" style="opacity: 0.6">{{ $t("n-more", { n: cocktail.tags.length - maxTags }) }}</li>
            </ul>
        </div>
    </RouterLink>
</template>

<script setup lang="ts">
import BarAssistantClient from "@/api/BarAssistantClient";
import { thumbHashToDataURL } from "thumbhash";
import { useI18n } from "vue-i18n";
import CocktailRating from "./CocktailRating.vue";
import IconFavorite from "../Icons/IconFavorite.vue";
import IconBarShelf from "../Icons/IconBarShelf.vue";
import IconPublicLink from "../Icons/IconPublicLink.vue";
import type { components } from "@/api/api";
import { computed, onMounted, useTemplateRef, type ComponentPublicInstance } from "vue";

type Cocktail = components["schemas"]["Cocktail"];

const props = defineProps<{
    cocktail: Cocktail;
    observer: IntersectionObserver;
}>();
const maxTags = 4;
const maxIngredients = 4;
const el = useTemplateRef<ComponentPublicInstance>("observeElement");
const { t } = useI18n();

const mainImage = computed(() => {
    const images = props.cocktail.images ?? [];

    // Copy before sort: mutating the prop's array reorders parent-owned state
    return [...images].sort((a, b) => a.sort - b.sort)[0];
});

const placeholderImage = computed(() => {
    if (mainImage.value && mainImage.value.placeholder_hash) {
        try {
            return thumbHashToDataURL(Uint8Array.from(atob(mainImage.value.placeholder_hash), (c) => c.charCodeAt(0)));
        } catch {
            // Corrupt hash from an import must not crash the grid render
        }
    }

    // Never bind an empty src: it resolves to the current page URL and fires
    // a bogus request per card. The real swap happens via data-img-src.
    return "/no-cocktail.jpg";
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
    const ingredients = (props.cocktail.ingredients?.map((i) => i.ingredient?.name).filter((name): name is string => Boolean(name)) ?? []);

    if (ingredients.length <= maxIngredients) {
        return ingredients;
    }

    return [...ingredients.slice(0, maxIngredients), t("n-more", { n: ingredients.length - maxIngredients })];
});

onMounted(() => {
    if (el.value) {
        props.observer.observe(el.value.$el);
    }
});
</script>
<style scoped>
.cocktail-grid-item {
    --_image-size: 325px;
    --_clr-content: var(--clr-gray-600);
    text-align: center;
    border-width: 3px;
    cursor: pointer;
    text-decoration: none;
    display: flex;
    flex-direction: column;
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

.cocktail-grid-item__ingredients {
    color: var(--_clr-content);
    font-size: 0.85rem;
}

.cocktail-grid-item__graphic {
    isolation: isolate;
}

.cocktail-grid-item__graphic img {
    width: 100%;
    height: var(--_image-size);
    border-top-left-radius: var(--radius-3);
    border-top-right-radius: var(--radius-3);
    object-fit: cover;
}

.cocktail-tags {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    list-style: none;
    padding: 0;
    gap: var(--gap-size-1);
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

    .cocktail-tags .chip {
        padding: 1px 5px;
        font-size: 0.65rem;
    }
}
</style>
