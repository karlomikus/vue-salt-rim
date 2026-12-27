<script setup lang="ts">
import {useBarLanguage} from "@/composables/useBarLanguage";
const { name: localName, shortNames }=useBarLanguage();
import { ref } from "vue";
import type { components } from "@/api/api";
import { useI18n } from "vue-i18n";
import OverlayLoader from "@/components/OverlayLoader.vue";
import HomeWelcome from "./HomeWelcome.vue";
import AppState from "../../AppState";
import EmptyState from "./../EmptyState.vue";
import BarAssistantClient from "@/api/BarAssistantClient";
import { useTitle } from "@/composables/title";
import ToggleIngredientShoppingCart from "../ToggleIngredientShoppingCart.vue";
import RecommendedIngredients from "../Ingredient/RecommendedIngredients.vue";
import StatusCheck from "../StatusCheck.vue";
import CatalogUpdateBanner from "./CatalogUpdateBanner.vue";
import IconShoppingCart from "../Icons/IconShoppingCart.vue";
import IconFavorite from "../Icons/IconFavorite.vue";
import IconCocktail from "../Icons/IconCocktail.vue";
import IconJigger from "../Icons/IconJigger.vue";
import IconRecommender from "../Icons/IconRecommender.vue";
import IconMedal from "../Icons/IconMedal.vue";
import ListItemContainer from "../ListItemContainer.vue";
import MiniRating from "@/components/MiniRating.vue";
import IngredientList from "../Ingredient/IngredientList.vue";
import IngredientListItem from "../Ingredient/IngredientListItem.vue";
import ImageThumb from "../ImageThumb.vue";
import MainIngredientDistribution from "../Ingredient/MainIngredientDistribution.vue";
import UserTasteProfile from "./UserTasteProfile.vue";

type BarTotals = components["schemas"]["BarTotalStatsResource"];
type Cocktail = components["schemas"]["Cocktail"];
type CocktailBasic = components["schemas"]["CocktailBasic"];
type Ingredient = components["schemas"]["Ingredient"];
type UserTasteProfile = components["schemas"]["UserTasteProfile"];
type BarIngredientDistribution = components["schemas"]["BarIngredientDistributionResource"];
type BarTopStats = components["schemas"]["BarTopStatsResource"];

const { t } = useI18n();

useTitle(t("bars.bar"));

const appState = new AppState();
const favoriteCocktails = ref<Cocktail[]>([]);
const latestCocktails = ref<Cocktail[]>([]);
const shoppingListIngredients = ref<Ingredient[]>([]);
const latestIngredients = ref<Ingredient[]>([]);
const recommendedCocktails = ref<CocktailBasic[]>([]);
const tasteProfile = ref<UserTasteProfile | null>(null);
const maxItems = ref(8);
const stats = ref<BarTotals | null>(null);
const ingredientDistribution = ref<BarIngredientDistribution | null>(null);
const topRated = ref<BarTopStats | null>(null);

const loaders = ref({
    cocktailFavorites: false,
    cocktailLatest: false,
    shoppingList: false,
    barStats: false,
    favoriteIngredients: false,
    latestIngredients: false,
    recommendedIngredients: false,
    recommendedCocktails: false,
    userTasteProfile: false,
    ingredientDistribution: false,
    topStats: false,
});

async function refreshShelf() {
    loaders.value.cocktailFavorites = true;
    loaders.value.cocktailLatest = true;
    loaders.value.latestIngredients = true;
    loaders.value.barStats = true;
    loaders.value.shoppingList = true;
    loaders.value.recommendedIngredients = true;
    loaders.value.recommendedCocktails = true;

    BarAssistantClient.getRecommendedCocktails()
        .then((resp) => {
            recommendedCocktails.value = resp?.data ?? [];
        })
        .finally(() => {
            loaders.value.recommendedCocktails = false;
        });

    BarAssistantClient.getCocktails({
        "filter[favorites]": true,
        per_page: maxItems.value,
        sort: "-favorited_at",
        include: "ratings,ingredients.ingredient,images",
    })
        .then((resp) => {
            favoriteCocktails.value = resp?.data ?? [];
        })
        .finally(() => {
            loaders.value.cocktailFavorites = false;
        });

    BarAssistantClient.getCocktails({ per_page: maxItems.value, sort: "-created_at", include: "ratings,ingredients.ingredient,images" })
        .then((resp) => {
            latestCocktails.value = resp?.data ?? [];
        })
        .finally(() => {
            loaders.value.cocktailLatest = false;
        });

    BarAssistantClient.getIngredients({ "filter[on_shopping_list]": true, per_page: maxItems.value, include: "images" })
        .then((resp) => {
            shoppingListIngredients.value = resp?.data ?? [];
        })
        .finally(() => {
            loaders.value.shoppingList = false;
        });

    BarAssistantClient.getIngredients({ per_page: maxItems.value, sort: "-created_at", include: "images,ancestors" })
        .then((resp) => {
            latestIngredients.value = resp?.data ?? [];
        })
        .finally(() => {
            loaders.value.latestIngredients = false;
        });

    BarAssistantClient.getBarTotals(appState.bar.id)
        .then((resp) => {
            stats.value = resp?.data ?? null;
        })
        .finally(() => {
            loaders.value.barStats = false;
        });

    BarAssistantClient.getMemberTasteProfile(appState.bar.id)
        .then((resp) => {
            tasteProfile.value = resp?.data ?? null;
        })
        .finally(() => {
            loaders.value.userTasteProfile = false;
        });

    BarAssistantClient.getIngredientDistribution(appState.bar.id)
        .then((resp) => {
            ingredientDistribution.value = resp?.data ?? null;
        })
        .finally(() => {
            loaders.value.ingredientDistribution = false;
        });

    BarAssistantClient.getBarTopStats(appState.bar.id)
        .then((resp) => {
            topRated.value = resp?.data ?? null;
        })
        .finally(() => {
            loaders.value.topStats = false;
        });
}

refreshShelf();
</script>

<template>
    <StatusCheck></StatusCheck>
    <CatalogUpdateBanner></CatalogUpdateBanner>
    <HomeWelcome :stats="stats"/>
    <div class="shelf-container">
        <div class="shelf-grid">
            <div class="shelf-grid__col" style="isolation: isolate;">
                <OverlayLoader v-if="loaders.barStats"></OverlayLoader>
                <h3 class="page-subtitle">{{ $t('ui.ingredientStats') }}</h3>
                <RecommendedIngredients v-if="stats?.total_cocktails" :stats="stats"></RecommendedIngredients>
                <EmptyState v-else>
                    <template #icon>
                        <IconRecommender></IconRecommender>
                    </template>
                    <template #default> {{ $t("ingredients-not-found") }} </template>
                </EmptyState>
                <MainIngredientDistribution v-if="ingredientDistribution" :stats="ingredientDistribution"></MainIngredientDistribution>
            </div>
            <div class="shelf-grid__col" v-if="tasteProfile">
                <h3 class="page-subtitle">{{ $t('ui.tasteProfile') }}</h3>
                <UserTasteProfile :profile="tasteProfile"></UserTasteProfile>
            </div>
        </div>
        <div class="shelf-grid">
            <div class="shelf-grid__col" style="isolation: isolate;">
                <OverlayLoader v-if="loaders.recommendedCocktails"></OverlayLoader>
                <h3 class="page-subtitle">{{ $t("shelf.recommended-cocktails") }}</h3>
                <div class="salt-rim-list" v-if="recommendedCocktails.length > 0">
                    <ListItemContainer tag="RouterLink" :to="{ name: 'cocktails.show', params: { id: cocktail.slug } }" v-for="cocktail in recommendedCocktails" :key="cocktail.id">
                        <template #image v-if="cocktail.image">
                            <ImageThumb :image="cocktail.image"></ImageThumb>
                        </template>
                        <template #content>
                            <h5 class="sr-list-item-title">{{ localName(cocktail) }}</h5>
                            <p v-if="cocktail.short_ingredients">
                                {{ shortNames(cocktail).join(" · ") }}
                            </p>
                        </template>
                    </ListItemContainer>
                </div>
                <EmptyState v-else>
                    <template #icon>
                        <IconRecommender></IconRecommender>
                    </template>
                    <template #default>
                        {{ $t("missing-recommended-cocktails") }}
                    </template>
                </EmptyState>
            </div>
            <div class="shelf-grid__col" style="isolation: isolate;">
                <h3 class="page-subtitle">{{ $t("your-shopping-list") }}</h3>
                <OverlayLoader v-if="loaders.shoppingList"></OverlayLoader>
                <IngredientList v-if="shoppingListIngredients.length > 0" :ingredients="shoppingListIngredients" :link="false" size="default">
                    <template #item="{ ingredient }">
                        <IngredientListItem :ingredient="ingredient" :link="false" :image-url="ingredient.images?.[0]?.url ?? null" size="default">
                            <p>
                                <ToggleIngredientShoppingCart
                                    v-if="ingredient.in_shopping_list !== undefined"
                                    :ingredient="ingredient"
                                    v-model="ingredient.in_shopping_list"
                                ></ToggleIngredientShoppingCart>
                            </p>
                        </IngredientListItem>
                    </template>
                </IngredientList>
                <EmptyState v-else>
                    <template #icon>
                        <IconShoppingCart></IconShoppingCart>
                    </template>
                    <template #default>
                        {{ $t("missing.ingredients") }}
                    </template>
                </EmptyState>
            </div>
            <div class="shelf-grid__col" style="isolation: isolate;">
                <OverlayLoader v-if="loaders.topStats"></OverlayLoader>
                <h3 class="page-subtitle">{{ $t('ui.preferred') }}</h3>
                <div class="salt-rim-list" v-if="topRated && topRated.top_member_ingredients.length > 0">
                    <ListItemContainer
                        tag="RouterLink"
                        v-for="ingredient in topRated.top_member_ingredients"
                        :key="ingredient.id"
                        :to="{ name: 'ingredients.show', params: { id: ingredient.slug } }"
                    >
                        <template #content>
                            <h5 class="sr-list-item-title">{{ localName(ingredient) }}</h5>
                            <p>{{ $t('ui.usedIn') }} {{ $t("n-cocktails", ingredient.cocktails_count) }}</p>
                        </template>
                    </ListItemContainer>
                </div>
                <EmptyState v-else>
                    <template #icon>
                        <IconMedal></IconMedal>
                    </template>
                    <template #default> {{ $t("ingredients-not-found") }} </template>
                </EmptyState>
            </div>
        </div>
        <div class="shelf-grid">
            <div class="shelf-grid__col" style="isolation: isolate;">
                <OverlayLoader v-if="loaders.cocktailLatest"></OverlayLoader>
                <h3 class="page-subtitle">{{ $t("latest.cocktails") }}</h3>
                <div class="salt-rim-list" v-if="latestCocktails.length > 0">
                    <ListItemContainer tag="RouterLink" v-for="cocktail in latestCocktails" :key="cocktail.id" :to="{ name: 'cocktails.show', params: { id: cocktail.slug } }">
                        <template #image v-if="cocktail.images && cocktail.images[0]">
                            <ImageThumb :image="cocktail.images[0]"></ImageThumb>
                        </template>
                        <template #content>
                            <h5 class="sr-list-item-title">
                                {{ localName(cocktail) }}
                                <MiniRating v-if="cocktail.rating && (cocktail.rating.user ?? 0) > 0" :rating="cocktail.rating.user ?? 0"></MiniRating>
                            </h5>
                            <p v-if="cocktail.ingredients && cocktail.ingredients.length > 0">
                                {{ cocktail.ingredients.map((i) => localName(i.ingredient)).join(" · ") }}
                            </p>
                        </template>
                    </ListItemContainer>
                </div>
                <EmptyState v-else>
                    <template #icon>
                        <IconCocktail></IconCocktail>
                    </template>
                    <template #default>
                        {{ $t("missing-cocktails") }}
                    </template>
                </EmptyState>
            </div>
            <div class="shelf-grid__col" style="isolation: isolate;">
                <OverlayLoader v-if="loaders.latestIngredients"></OverlayLoader>
                <h3 class="page-subtitle">{{ $t("latest.ingredients") }}</h3>
                <IngredientList v-if="latestIngredients.length > 0" :ingredients="latestIngredients" size="default">
                    <template #item="{ ingredient }">
                        <IngredientListItem
                            :ingredient="ingredient"
                            :image-url="ingredient.images?.[0]?.url ?? null"
                            :subtitle="ingredient.hierarchy.path_to_self ?? t('uncategorized')"
                            size="default"
                        ></IngredientListItem>
                    </template>
                </IngredientList>
                <EmptyState v-else>
                    <template #icon>
                        <IconJigger></IconJigger>
                    </template>
                    <template #default> {{ $t("ingredients-not-found") }} </template>
                </EmptyState>
            </div>
            <div class="shelf-grid__col" style="isolation: isolate;">
                <OverlayLoader v-if="loaders.cocktailFavorites"></OverlayLoader>
                <h3 class="page-subtitle">{{ $t("latest.favorites") }}</h3>
                <div class="salt-rim-list" v-if="favoriteCocktails.length > 0">
                    <ListItemContainer tag="RouterLink" v-for="cocktail in favoriteCocktails" :key="cocktail.id" :to="{ name: 'cocktails.show', params: { id: cocktail.slug } }">
                        <template #image v-if="cocktail.images && cocktail.images.length > 0">
                            <ImageThumb :image="cocktail.images[0]"></ImageThumb>
                        </template>
                        <template #content>
                            <h5 class="sr-list-item-title">{{ localName(cocktail) }}</h5>
                            <p v-if="cocktail.ingredients">{{ cocktail.ingredients.map((i) => localName(i.ingredient)).join(" · ") }}</p>
                        </template>
                    </ListItemContainer>
                </div>
                <EmptyState v-else>
                    <template #icon>
                        <IconFavorite></IconFavorite>
                    </template>
                    <template #default>
                        {{ $t("missing-favorites") }}
                    </template>
                </EmptyState>
            </div>
        </div>
    </div>
</template>

<style scoped>
.shelf-container {
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-4);
}
.shelf-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
    gap: var(--gap-size-3);
}

@media (max-width: 450px) {
    .shelf-grid {
        grid-template-columns: 100%;
    }
}

.list-grid__container {
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-2);
}

.shelf-stats-count {
    padding: var(--gap-size-2) var(--gap-size-3);
    display: flex;
    flex-direction: column;
    text-decoration: none;
}

.shelf-stats-count small {
    color: var(--clr-gray-500);
}

.dark-theme .shelf-stats-count small {
    color: var(--clr-gray-400);
}

.shelf-grid__col .page-subtitle {
    margin-bottom: var(--gap-size-2);
}

.salt-rim-list {
    display: flex;
    flex-direction: column;
}
</style>
