import { ref, shallowRef, watch } from "vue";
import type { MultiSearchParams } from "meilisearch";
import BarAssistantClient from "@/api/BarAssistantClient";
import type { components } from "@/api/api";
import type { SearchResults } from "@/api/SearchResults";
import AppState from "@/AppState";

type Scope = "cocktails" | "ingredients" | "all";
type CocktailHit = SearchResults["cocktail"];
type IngredientHit = SearchResults["ingredient"];
type Matches = {
    cocktails: CocktailHit[];
    ingredients: IngredientHit[];
    totals: { cocktails: number; ingredients: number };
};

export function ingredientHit(ingredient: components["schemas"]["Ingredient"], barId: number): IngredientHit {
    return {
        id: ingredient.id,
        catalog_id: ingredient.catalog_id,
        slug: ingredient.slug,
        name: ingredient.name,
        zh: ingredient.zh,
        strength: ingredient.strength,
        color: ingredient.color,
        units: ingredient.units,
        image_url: ingredient.images?.[0]?.url ?? null,
        description: ingredient.description,
        category: ingredient.hierarchy.path_to_self ?? null,
        bar_id: barId,
    };
}

async function basic(scope: Scope, q: string, limit: number, barId: number): Promise<Matches> {
    const params = { "filter[name]": q || undefined, per_page: limit, sort: q ? "relevance" : "name" };
    const [recipes, stock] = await Promise.all([
        scope !== "ingredients" ? BarAssistantClient.getCocktails({ ...params, include: "images,ingredients.ingredient,tags" }) : null,
        scope !== "cocktails" ? BarAssistantClient.getIngredients({ ...params, include: "images,ancestors" }) : null,
    ]);
    return {
        cocktails: (recipes?.data ?? []).map((recipe) => {
            const image = recipe.images?.[0];
            const ingredients = recipe.ingredients?.flatMap((line) => (line.ingredient ? [line.ingredient] : [])) ?? [];
            return {
                id: recipe.id,
                catalog_id: recipe.catalog_id,
                name: recipe.name,
                slug: recipe.slug,
                zh: recipe.zh,
                difficulty: recipe.difficulty,
                techniques: recipe.techniques,
                flavors: recipe.flavors,
                abv: recipe.abv,
                description: recipe.description,
                image_url: image ? BarAssistantClient.getImageThumbUrl(image.id) : null,
                short_ingredients: ingredients.map((item) => item.name),
                short_ingredients_zh: ingredients.map((item) => item.zh?.name ?? item.name),
                tags: recipe.tags?.map((tag) => tag.name) ?? [],
                bar_id: barId,
            };
        }),
        ingredients: (stock?.data ?? []).map((item) => ingredientHit(item, barId)),
        totals: { cocktails: recipes?.meta?.total ?? 0, ingredients: stock?.meta?.total ?? 0 },
    };
}

async function connect(host: string, barId: number) {
    // Refresh the bar-scoped search token once when opening the picker.
    const [{ Meilisearch }, bar] = await Promise.all([import("meilisearch"), BarAssistantClient.getBar(barId)]);
    const apiKey = bar?.data.search_token;
    return apiKey ? new Meilisearch({ host, apiKey }) : null;
}

export function titleRank(item: IngredientHit | CocktailHit, needle: string) {
    if (item.name.toLowerCase() === needle || item.zh?.name?.toLowerCase() === needle) return 2;
    return item.zh?.aliases?.some((alias) => alias.toLowerCase() === needle) ? 1 : 0;
}

async function instant(client: NonNullable<Awaited<ReturnType<typeof connect>>>, scope: Scope, q: string, limit: number, signal: AbortSignal): Promise<Matches> {
    const shared = ["id", "slug", "name", "catalog_id", "zh", "bar_id", "image_url", "description"];
    const attributes = {
        ingredients: [...shared, "strength", "color", "category", "units"],
        cocktails: [...shared, "short_ingredients", "short_ingredients_zh", "tags", "difficulty", "techniques", "flavors", "abv"],
    };
    const indexes = scope === "all" ? (["cocktails", "ingredients"] as const) : [scope];
    const queries = indexes.map((indexUid) => ({ indexUid, q, limit, attributesToRetrieve: attributes[indexUid] }));
    const { results } = await client.multiSearch<MultiSearchParams, IngredientHit | CocktailHit>({ queries }, { signal });
    const matches: Matches = { cocktails: [], ingredients: [], totals: { cocktails: 0, ingredients: 0 } };
    const needle = q.toLowerCase();
    for (const result of results) {
        // Meilisearch sometimes ranks a modified recipe ahead of its exact title.
        // Keep its native ranking intact within each group.
        if (needle) result.hits.sort((a, b) => titleRank(b, needle) - titleRank(a, needle));
        if (result.indexUid === "cocktails") {
            matches.cocktails = result.hits as CocktailHit[];
            matches.totals.cocktails = result.estimatedTotalHits ?? result.hits.length;
        } else {
            matches.ingredients = result.hits as IngredientHit[];
            matches.totals.ingredients = result.estimatedTotalHits ?? result.hits.length;
        }
    }
    return matches;
}

export function useCatalogSearch(scope: Scope, limit: number, initialQuery: string | null = null) {
    const { bar } = new AppState();
    const query = ref(initialQuery ?? "");
    const matches = shallowRef<Matches>({ cocktails: [], ingredients: [], totals: { cocktails: 0, ingredients: 0 } });
    const loading = ref(true);
    const failed = ref(false);
    const degraded = ref(false);
    const enabled = Boolean(window.srConfig.MEILISEARCH_URL && bar.search_host);
    const retryKey = ref(0);
    let connection: ReturnType<typeof connect> | undefined;
    function retry() {
        connection = undefined;
        degraded.value = false;
        retryKey.value++;
    }

    watch(
        [query, retryKey],
        ([text], _, cleanup) => {
            const controller = new AbortController();
            const { signal } = controller;
            loading.value = true;
            failed.value = false;
            const q = text.trim();
            const timer = window.setTimeout(
                async () => {
                    try {
                        if (enabled && !degraded.value) {
                            try {
                                connection ??= connect(bar.search_host!, bar.id);
                                const client = await connection;
                                if (signal.aborted) return;
                                if (client) {
                                    const result = await instant(client, scope, q, limit, AbortSignal.any([signal, AbortSignal.timeout(4000)]));
                                    if (!signal.aborted) matches.value = result;
                                    return;
                                }
                            } catch {
                                if (signal.aborted) return;
                            }
                            degraded.value = true;
                        }

                        const result = await basic(scope, q, limit, bar.id);
                        if (!signal.aborted) matches.value = result;
                    } catch {
                        if (!signal.aborted) failed.value = true;
                    } finally {
                        if (!signal.aborted) loading.value = false;
                    }
                },
                q ? 220 : 0,
            );
            cleanup(() => {
                clearTimeout(timer);
                controller.abort();
            });
        },
        { immediate: true },
    );

    return { query, matches, loading, failed, degraded, enabled, retry };
}
