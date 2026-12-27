import type { components } from "@/api/api";

type Shared = { image_url: string | null; description: string | null; bar_id: number };

export interface SearchResults {
    ingredient: components["schemas"]["IngredientBasic"] & Shared & { category: string | null };
    cocktail: Pick<components["schemas"]["Cocktail"], "id" | "name" | "slug" | "zh" | "catalog_id" | "difficulty" | "techniques" | "flavors" | "abv"> &
        Shared & {
            short_ingredients: string[];
            short_ingredients_zh: string[];
            tags: string[];
        };
}
