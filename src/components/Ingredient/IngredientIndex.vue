<template>
    <PageHeader>
        {{ $t("ingredient.ingredients") }}
        <template #actions>
            <RouterLink class="button button--outline" :to="{ name: 'ingredients.import' }">{{ $t("ingredient.import") }}</RouterLink>
            <template v-if="showShelfScan">
                <SaltRimDialog v-model="showShelfPhotoScanDialog">
                    <template #trigger>
                        <button type="button" class="button button--outline" @click.prevent="showShelfPhotoScanDialog = !showShelfPhotoScanDialog">
                            {{ $t("ingredient.shelf-photo") }}
                        </button>
                    </template>
                    <template #dialog>
                        <ShelfPhotoScan />
                    </template>
                </SaltRimDialog>
            </template>
            <template v-if="appState.isAdmin() || appState.isGeneral()">
                <RouterLink class="button button--dark" :to="{ name: 'ingredients.form' }">{{ $t("ingredient.add") }}</RouterLink>
            </template>
        </template>
    </PageHeader>
    <Drawer v-model="showRefinements" :title="$t('filters')">
        <div class="resource-search__refinements__body">
            <Refinement id="sort" :title="$t('sort')" :collapsable="false">
                <select v-model="draftFilters.sort" class="form-select" :aria-label="t('sort')">
                    <option disabled>{{ $t("sort") }}:</option>
                    <option value="name">{{ $t("name") }}</option>
                    <option v-if="draftFilters.filter.name" value="relevance">{{ t("catalogBrowse.relevance") }}</option>
                    <option value="created_at">{{ $t("date-added") }}</option>
                    <option value="strength">{{ $t("strength") }}</option>
                    <option value="total_cocktails">{{ $t("total.cocktails") }}</option>
                    <option value="potential_bar_shelf_cocktails">{{ $t("ingredient.potential-bar-shelf-cocktails") }}</option>
                </select>
                <select v-model="draftSortDir" class="form-select" :aria-label="t('sort-direction')">
                    <option disabled>{{ $t("sort-direction") }}:</option>
                    <option value="">{{ $t("sort-asc") }}</option>
                    <option value="-">{{ $t("sort-desc") }}</option>
                </select>
            </Refinement>
            <Refinement id="per-page" :title="$t('search.results-per-page')" :collapsable="false">
                <select v-model="draftFilters.per_page" class="form-select" :aria-label="t('search.results-per-page')">
                    <option disabled>{{ $t("search.results-per-page") }}:</option>
                    <option value="25">25</option>
                    <option value="50">50</option>
                    <option value="100">100</option>
                </select>
            </Refinement>
            <Refinement id="global" :title="$t('global')" :collapsable="false">
                <div v-for="filter in availableRefinements.global" :key="filter.id" class="resource-search__refinements__refinement__item">
                    <input :id="'global-' + filter.id" v-model="draftFilters.filter[filter.id as keyof typeof draftFilters.filter]" type="checkbox" :value="filter.active" />
                    <label :for="'global-' + filter.id">{{ filter.name }}</label>
                </div>
            </Refinement>
            <Refinement
                id="ingredient-category"
                v-model="draftFilters.filter.descendants_of"
                :title="$t('category.title')"
                :refinements="refineCategories"
                :collapsable="false"
            ></Refinement>
            <Refinement id="origin" v-model="draftFilters.filter.origin" :searchable="true" :title="$t('origin')" :refinements="refineOrigins"></Refinement>
            <Refinement id="distillery" v-model="draftFilters.filter.distillery" :searchable="true" :title="$t('distillery')" :refinements="refineDistilleries"></Refinement>
            <Refinement
                id="taste-descriptor"
                v-model="draftFilters.filter.taste_descriptor"
                :searchable="true"
                :title="$t('taste-descriptors')"
                :refinements="refineTasteDescriptors"
            >
                <template #extra>
                    <div class="taste-match-mode">
                        <SegmentedControl v-model="draftTasteMatchMode" :options="tasteMatchModeOptions" :aria-label="$t('taste.match-mode')"></SegmentedControl>
                    </div>
                </template>
            </Refinement>
            <Refinement id="strength" v-model="draftFilters.filter.strength" :title="$t('strength')" :refinements="refineStrength" type="radio"></Refinement>
            <Refinement id="user-rating" v-model="draftFilters.filter.user_rating_min as any" :title="$t('your-rating')" :refinements="refineRatings" type="radio"></Refinement>
            <Refinement id="avg-rating" v-model="draftFilters.filter.average_rating_min as any" :title="$t('avg-rating')" :refinements="refineRatings" type="radio"></Refinement>
            <Refinement
                id="review-recommendation"
                v-model="draftFilters.filter.review_recommendation"
                :title="$t('review.recommendation-label')"
                :refinements="refineRecommendations"
            ></Refinement>
        </div>
        <template #footer>
            <button type="button" class="button button--dark" @click="applyFilters">{{ $t("apply-filters") }}</button>
        </template>
    </Drawer>
    <div class="resource-search-wrapper">
        <div class="resource-search">
            <div class="resource-search__content">
                <div class="resource-search__content__filter" style="margin-bottom: 1rem">
                    <button
                        type="button"
                        class="button button--input"
                        :aria-label="t('filters')"
                        :aria-expanded="showRefinements"
                        @click.prevent="showRefinements = !showRefinements"
                    >
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">
                            <path fill="none" d="M0 0h24v24H0z" />
                            <path
                                d="M6.17 18a3.001 3.001 0 0 1 5.66 0H22v2H11.83a3.001 3.001 0 0 1-5.66 0H2v-2h4.17zm6-7a3.001 3.001 0 0 1 5.66 0H22v2h-4.17a3.001 3.001 0 0 1-5.66 0H2v-2h10.17zm-6-7a3.001 3.001 0 0 1 5.66 0H22v2H11.83a3.001 3.001 0 0 1-5.66 0H2V4h4.17z"
                            />
                        </svg>
                        <div v-show="totalActiveRefinements > 0" class="resource-search__content__filter__count">{{ totalActiveRefinements }}</div>
                    </button>
                    <input
                        v-model="activeFilters.filter.name"
                        class="form-input"
                        type="search"
                        :aria-label="t('placeholder.search-ingredients')"
                        :placeholder="t('catalogBrowse.ingredientSearch')"
                        @input="debounceSearch"
                        @keyup.enter="submitSearch"
                    />
                    <SaltRimDialog v-if="appState.isAdmin()" v-model="showAddToMenuDialog">
                        <template #trigger>
                            <button type="button" class="button button--input" :title="$t('menu.add-multiple')" @click.prevent="showAddToMenuDialog = !showAddToMenuDialog">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">
                                    <path fill="none" d="M0 0h24v24H0z" />
                                    <path
                                        d="M12.414 5H21a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h7.414l2 2zM4 5v14h16V7h-8.414l-2-2H4zm7 7V9h2v3h3v2h-3v3h-2v-3H8v-2h3z"
                                    />
                                </svg>
                            </button>
                        </template>
                        <template #dialog>
                            <MenuAddDialog
                                :title="$t('menu.add-multiple')"
                                :items="menuItems"
                                :menu-item-type="'ingredient'"
                                @menu-add-dialog-closed="showAddToMenuDialog = false"
                            />
                        </template>
                    </SaltRimDialog>
                    <button v-show="totalActiveRefinements > 0" type="button" class="button button--input" :title="$t('clear-filters')" @click.prevent="clearRefinements">
                        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24">
                            <path
                                d="M12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22ZM12 20C16.4183 20 20 16.4183 20 12C20 7.58172 16.4183 4 12 4C7.58172 4 4 7.58172 4 12C4 16.4183 7.58172 20 12 20ZM12 10.5858L14.8284 7.75736L16.2426 9.17157L13.4142 12L16.2426 14.8284L14.8284 16.2426L12 13.4142L9.17157 16.2426L7.75736 14.8284L10.5858 12L7.75736 9.17157L9.17157 7.75736L12 10.5858Z"
                            ></path>
                        </svg>
                    </button>
                </div>
                <div>
                    <IngredientGridContainer v-if="isLoading && !ingredients.length" class="ingredient-grid-skeletons" aria-busy="true">
                        <div v-for="n in 24" :key="n" class="block-container ingredient-grid-skeleton" aria-hidden="true">
                            <div class="ingredient-grid-skeleton__header">
                                <SaltRimSkeleton :index="n - 1" :width="45" :height="45" :radius="1" />
                                <div class="ingredient-grid-skeleton__title">
                                    <SaltRimSkeleton :index="n" :width="'55%'" :height="10" :radius="2" />
                                    <SaltRimSkeleton :index="n + 1" :width="'85%'" :height="18" :radius="2" />
                                </div>
                            </div>
                            <div class="ingredient-grid-skeleton__content">
                                <SaltRimSkeleton :index="n + 2" :width="'100%'" :height="12" :radius="2" />
                                <SaltRimSkeleton :index="n + 3" :width="'70%'" :height="12" :radius="2" />
                            </div>
                        </div>
                    </IngredientGridContainer>
                    <IngredientGridContainer v-if="ingredients.length > 0" :aria-busy="isLoading">
                        <IngredientGridItem v-for="ingredient in ingredients" :key="ingredient.id" :ingredient="ingredient" />
                    </IngredientGridContainer>
                    <EmptyState v-if="loadFailed" style="margin-top: 1rem">
                        <p role="alert">{{ t("catalogBrowse.error") }}</p>
                        <button type="button" class="button" @click="refreshIngredients">{{ t("learn.retry") }}</button>
                    </EmptyState>
                    <EmptyState v-else-if="ingredients.length == 0 && !isLoading" style="margin-top: 1rem">
                        <template #icon>
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="32" height="32">
                                <path
                                    d="M11 2C15.968 2 20 6.032 20 11C20 15.968 15.968 20 11 20C6.032 20 2 15.968 2 11C2 6.032 6.032 2 11 2ZM11 18C14.8675 18 18 14.8675 18 11C18 7.1325 14.8675 4 11 4C7.1325 4 4 7.1325 4 11C4 14.8675 7.1325 18 11 18ZM19.4853 18.0711L22.3137 20.8995L20.8995 22.3137L18.0711 19.4853L19.4853 18.0711Z"
                                ></path>
                            </svg>
                        </template>
                        <strong>{{ $t("ingredients-not-found") }}</strong
                        ><br />
                        {{ $t("ui.tryFilter") }}<br />
                        <a href="#" @click.prevent="clearRefinements">{{ $t("clear-filters") }}</a>
                    </EmptyState>
                </div>
                <Pagination v-if="meta?.total && !loadFailed" :meta="meta" @page-changed="handlePageChange"></Pagination>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import SaltRimDialog from "./../Dialog/SaltRimDialog.vue";
import MenuAddDialog from "../Menu/MenuAddDialog.vue";
import IngredientGridContainer from "./../Ingredient/IngredientGridContainer.vue";
import IngredientGridItem from "./../Ingredient/IngredientGridItem.vue";
import PageHeader from "./../PageHeader.vue";
import Drawer from "./../Drawer.vue";
import Refinement, { type RefinementRange } from "./../Search/SearchRefinement.vue";
import SegmentedControl from "./../SegmentedControl.vue";
import Pagination, { type PaginationMeta } from "./../Search/SearchPagination.vue";
import { catalogQuery, filterEnabled, useCatalogQuery } from "@/composables/useCatalogQuery";
import EmptyState from "./../EmptyState.vue";
import AppState from "../../AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import { useTitle } from "@/composables/title";
import { computed, ref, watch, onBeforeUnmount } from "vue";
import type { components, operations } from "@/api/api";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { useRoute, useRouter, type LocationQueryRaw } from "vue-router";
import ShelfPhotoScan from "./ShelfPhotoScan.vue";
import SaltRimSkeleton from "../SaltRimSkeleton.vue";

type IngredientQuery = NonNullable<operations["listIngredients"]["parameters"]["query"]>;
type Ingredient = components["schemas"]["Ingredient"];

const { t, name, term } = useBarLanguage();
const route = useRoute();
const router = useRouter();

const appState = new AppState();
const isLoading = ref(false);
const loadFailed = ref(false);
let lastRequest = 0;
const showRefinements = ref(false);
const showAddToMenuDialog = ref(false);
const showShelfPhotoScanDialog = ref(false);
const sortDir = ref("");
const draftSortDir = ref("");
const meta = ref<PaginationMeta | null>(null);
const ingredients = ref<Ingredient[]>([]);
const availableRefinements = ref({
    categories: [] as Ingredient[],
    origins: [] as { name: string }[],
    distilleries: [] as { name: string }[],
    tasteDescriptors: [] as { name: string; group?: string | null }[],
    global: [
        { name: t("bar-shelf-ingredients"), active: false, id: "bar_shelf" },
        { name: t("shopping-list-ingredients"), active: false, id: "on_shopping_list" },
        { name: t("used-as-main-ingredient"), active: false, id: "main_ingredients" },
        { name: t("ingredient.complex"), active: false, id: "complex" },
    ],
    strength: [
        { name: "0% " + t("ABV"), min: 0, max: 0, id: "strength_zero" },
        { name: "<= 20%", min: null, max: 20, id: "strength_weak" },
        { name: "20% - 40%", min: 20, max: 40, id: "strength_medium" },
        { name: "≥ 40%", min: 40, max: null, id: "strength_strong" },
    ],
});
const defaultRefinements = {
    sort: "name",
    per_page: 50,
    page: 1,
    filter: {
        name: null as string | null,
        catalog_id: null as string | null,
        descendants_of: [] as string[],
        origin: [] as string[],
        distillery: [] as string[],
        taste_descriptor: [] as string[],
        taste_descriptor_match: null as "any" | "all" | null,
        parent_ingredient_id: null as string[] | null,
        on_shelf: false,
        bar_shelf: false,
        main_ingredients: false,
        on_shopping_list: false,
        complex: false,
        strength: null as {
            min: number | null;
            max: number | null;
        } | null,
        user_rating_min: null as number | null,
        average_rating_min: null as number | null,
        review_recommendation: [] as string[],
    },
};
const activeFilters = ref(defaultRefinements);
const draftFilters = ref(cloneFilters(defaultRefinements));

function cloneFilters(filters: typeof defaultRefinements) {
    return JSON.parse(JSON.stringify(filters)) as typeof defaultRefinements;
}

const { debounceSearch, submitSearch, cancelSearch } = useCatalogQuery(() => {
    const filters = activeFilters.value;
    filters.filter.name = filters.filter.name?.trim() || null;
    if (filters.sort === "name" && !sortDir.value && filters.filter.name) filters.sort = "relevance";
    if (filters.sort === "relevance" && !filters.filter.name) {
        filters.sort = "name";
        sortDir.value = "";
    }
    handlePageChange(1);
});

onBeforeUnmount(() => {
    lastRequest++;
});

watch(
    () => route.query,
    () => {
        if (route.name === "ingredients") {
            queryToState();
            refreshIngredients();
        }
    },
    { immediate: true },
);

const refineCategories = computed(() => {
    return availableRefinements.value.categories.map((c) => {
        return {
            id: c.id,
            value: c.id,
            name: name(c),
        };
    });
});

const refineOrigins = computed(() => {
    return availableRefinements.value.origins.map((o) => {
        return {
            id: o.name,
            value: o.name,
            name: o.name,
        };
    });
});

const refineDistilleries = computed(() => {
    return availableRefinements.value.distilleries.map((d) => {
        return {
            id: d.name,
            value: d.name,
            name: d.name,
        };
    });
});

const refineTasteDescriptors = computed(() => {
    return availableRefinements.value.tasteDescriptors.map((d) => {
        return {
            id: d.name,
            value: d.name,
            name: term(d.name, "taste_descriptors"),
        };
    });
});

const tasteMatchModeOptions = computed(() => [
    { label: t("taste.match-any"), value: "any" as const },
    { label: t("taste.match-all"), value: "all" as const },
]);

// `any` is the API default and is intentionally not stored in the filter state,
// so it is never sent to the backend and never persisted in the URL.
const draftTasteMatchMode = computed({
    get: () => draftFilters.value.filter.taste_descriptor_match ?? "any",
    set: (value: string | number | boolean | null) => {
        draftFilters.value.filter.taste_descriptor_match = value === "all" ? "all" : null;
    },
});

const refineStrength = computed(() => {
    return availableRefinements.value.strength.map((m) => {
        return {
            id: m.id,
            value: { min: m.min, max: m.max } as RefinementRange,
            name: m.name,
        };
    });
});

const refineRatings = computed(() => {
    return [1, 2, 3, 4, 5].map((rating) => ({
        id: rating,
        value: rating,
        name: ">= " + "★".repeat(rating),
    }));
});

const refineRecommendations = computed(() => {
    return [
        { id: "avoid", value: "avoid", name: t("review.recommendation-avoid") },
        { id: "decent", value: "decent", name: t("review.recommendation-decent") },
        { id: "recommend", value: "recommend", name: t("review.recommendation-recommend") },
    ];
});

const totalActiveRefinements = computed(() => {
    let total = 0;

    Object.values(activeFilters.value.filter).forEach((element) => {
        if (Array.isArray(element) && element.length > 0) {
            return total++;
        }

        if (typeof element == "boolean" && element == true) {
            return total++;
        }

        if (typeof element == "string" && element && element.length > 0) {
            return total++;
        }

        if (typeof element == "number") {
            return total++;
        }

        if (element !== null && !Array.isArray(element) && element !== false) {
            Object.values(element).forEach((value) => {
                if (value !== null && value !== false) {
                    return total++;
                }
            });
        }
    });

    return total;
});

const menuItems = computed(() => {
    return ingredients.value.map((ingredient) => {
        return ingredient.id;
    });
});

const showShelfScan = computed(() => {
    return (appState.isAdmin() || appState.isGeneral()) && appState.isAiEnabled;
});

function queryToState() {
    cancelSearch();
    const queryString = catalogQuery(route.fullPath) as IngredientQuery;
    sortDir.value = queryString.sort?.startsWith("-") ? "-" : "";

    activeFilters.value = {
        sort: queryString.sort?.replace(/^-/, "") || (queryString.filter?.name ? "relevance" : defaultRefinements.sort),
        per_page: queryString.per_page || defaultRefinements.per_page,
        page: queryString.page || defaultRefinements.page,
        filter: {
            name: queryString.filter?.name || null,
            catalog_id: queryString.filter?.catalog_id ?? null,
            descendants_of: queryString.filter?.descendants_of?.split(",") || [],
            origin: queryString.filter?.origin ? String(queryString.filter.origin).split(",") : [],
            distillery: queryString.filter?.distillery ? String(queryString.filter.distillery).split(",") : [],
            taste_descriptor: queryString.filter?.taste_descriptor ? String(queryString.filter.taste_descriptor).split(",") : [],
            taste_descriptor_match: ["any", "all"].includes(String(queryString.filter?.taste_descriptor_match))
                ? (String(queryString.filter?.taste_descriptor_match) as "any" | "all")
                : null,
            parent_ingredient_id: queryString.filter?.parent_ingredient_id?.split(",") || [],
            on_shelf: filterEnabled(queryString.filter?.on_shelf),
            bar_shelf: filterEnabled(queryString.filter?.bar_shelf),
            main_ingredients: filterEnabled(queryString.filter?.main_ingredients),
            on_shopping_list: filterEnabled(queryString.filter?.on_shopping_list),
            complex: filterEnabled(queryString.filter?.complex),
            strength:
                queryString.filter?.strength_min || queryString.filter?.strength_max
                    ? {
                          min: queryString.filter.strength_min ? Number(queryString.filter.strength_min) : null,
                          max: queryString.filter.strength_max ? Number(queryString.filter.strength_max) : null,
                      }
                    : null,
            user_rating_min: queryString.filter?.user_rating_min ? Number(queryString.filter.user_rating_min) : null,
            average_rating_min: queryString.filter?.average_rating_min ? Number(queryString.filter.average_rating_min) : null,
            review_recommendation: queryString.filter?.review_recommendation ? String(queryString.filter.review_recommendation).split(",") : [],
        },
    };
}

function stateToQuery(): IngredientQuery {
    const query: IngredientQuery = {};

    query.per_page = activeFilters.value.per_page;
    query.page = activeFilters.value.page;
    query.sort = `${sortDir.value}${activeFilters.value.sort}`;
    query.filter = {
        name: activeFilters.value.filter.name || undefined,
        catalog_id: activeFilters.value.filter.catalog_id ?? undefined,
        descendants_of: activeFilters.value.filter.descendants_of.length > 0 ? activeFilters.value.filter.descendants_of.join(",") : undefined,
        origin: activeFilters.value.filter.origin.length > 0 ? activeFilters.value.filter.origin.join(",") : undefined,
        distillery: activeFilters.value.filter.distillery.length > 0 ? activeFilters.value.filter.distillery.join(",") : undefined,
        taste_descriptor: activeFilters.value.filter.taste_descriptor.length > 0 ? activeFilters.value.filter.taste_descriptor.join(",") : undefined,
        taste_descriptor_match: activeFilters.value.filter.taste_descriptor_match ?? undefined,
        parent_ingredient_id: (activeFilters.value.filter.parent_ingredient_id?.length ?? 0) > 0 ? activeFilters.value.filter.parent_ingredient_id?.join(",") : undefined,
        on_shelf: activeFilters.value.filter.on_shelf || undefined,
        bar_shelf: activeFilters.value.filter.bar_shelf || undefined,
        main_ingredients: activeFilters.value.filter.main_ingredients || undefined,
        on_shopping_list: activeFilters.value.filter.on_shopping_list || undefined,
        complex: activeFilters.value.filter.complex || undefined,
        strength_min: activeFilters.value.filter.strength?.min ?? undefined,
        strength_max: activeFilters.value.filter.strength?.max ?? undefined,
        user_rating_min: activeFilters.value.filter.user_rating_min ?? undefined,
        average_rating_min: activeFilters.value.filter.average_rating_min ?? undefined,
        review_recommendation: activeFilters.value.filter.review_recommendation.length > 0 ? activeFilters.value.filter.review_recommendation.join(",") : undefined,
    };

    return query;
}

async function refreshIngredients() {
    const request = ++lastRequest;
    loadFailed.value = false;
    const query = {
        ...stateToQuery(),
        include: "images,ancestors",
    };

    isLoading.value = true;
    try {
        const resp = await BarAssistantClient.getIngredients(query);
        if (request !== lastRequest) return;
        if (resp) {
            ingredients.value = resp.data ?? [];
            availableRefinements.value.origins = resp.meta?.filters?.origins ?? [];
            availableRefinements.value.distilleries = resp.meta?.filters?.distilleries ?? [];
            availableRefinements.value.tasteDescriptors = resp.meta?.filters?.taste_descriptors ?? [];
            meta.value = {
                current_page: resp?.meta?.current_page || 1,
                last_page: resp?.meta?.last_page || 1,
                to: resp?.meta?.to || 0,
                total: resp?.meta?.total || 0,
            };
        }
    } catch {
        if (request === lastRequest) {
            ingredients.value = [];
            loadFailed.value = true;
            meta.value = null;
        }
    } finally {
        if (request === lastRequest) isLoading.value = false;
    }
}

function updateRouterPath() {
    const query = stateToQuery();

    router.push({
        query: query as LocationQueryRaw,
    });
}

function applyFilters() {
    activeFilters.value = cloneFilters(draftFilters.value);
    activeFilters.value.page = 1;
    sortDir.value = draftSortDir.value;
    showRefinements.value = false;
    updateRouterPath();
}

watch(showRefinements, (isOpen) => {
    if (isOpen) {
        draftFilters.value = cloneFilters(activeFilters.value);
        draftSortDir.value = sortDir.value;
    }
});

function handlePageChange(toPage: number) {
    activeFilters.value.page = toPage;
    updateRouterPath();
}

function clearRefinements() {
    cancelSearch();
    activeFilters.value = structuredClone(defaultRefinements);
    sortDir.value = "";
    meta.value = null;
    updateRouterPath();
}

async function fetchRefinements() {
    availableRefinements.value.categories = (await BarAssistantClient.getIngredients({ "filter[parent_ingredient_id]": "null", per_page: 500 }))?.data ?? [];
}

function init() {
    useTitle(t("ingredient.ingredients"));

    fetchRefinements();
}

init();
</script>

<style scoped>
.ingredient-grid-skeleton {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-3);
    padding: var(--gap-size-3);
}

.ingredient-grid-skeleton__header {
    display: flex;
    align-items: center;
    gap: var(--gap-size-2);
}

.ingredient-grid-skeleton__title {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-1);
}

.ingredient-grid-skeleton__content {
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-2);
}
</style>
