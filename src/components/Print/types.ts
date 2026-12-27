import type { useBarLanguage } from '@/composables/useBarLanguage';
import type { components } from "@/api/api";

/** Flattened ingredient shape used for print rendering. */
export interface CocktailPrintIngredient {
    name: string;
    amount: number;
    amount_max: number | null;
    units: string;
    optional: boolean;
    note: string | null;
    substitutes: CocktailPrintSubstitute[];
}

export interface CocktailPrintSubstitute {
    name: string;
    amount: number | null;
    amount_max: number | null;
    units: string | null;
}

export interface CocktailPrintImage {
    url: string;
    copyright: string | null;
}

/** Normalized cocktail model consumed by PrintCocktail.vue. */
export interface CocktailPrintModel {
    name: string;
    description: string | null;
    instructions: string;
    garnish: string | null;
    images: CocktailPrintImage[];
    ingredients: CocktailPrintIngredient[];
}

/** Map an authenticated Cocktail API response to the print model. */
export function mapCocktailToPrintModel(cocktail: components["schemas"]["Cocktail"],{ name, text, ingredientNote }: ReturnType<typeof useBarLanguage>): CocktailPrintModel {
    return {
        name: name(cocktail),
        description: text(cocktail,"description"),
        instructions: text(cocktail,"instructions"),
        garnish: text(cocktail,"garnish"),
        images: (cocktail.images ?? []).map((img) => ({
            url: img.url ?? "",
            copyright: img.copyright ?? null,
        })),
        ingredients: (cocktail.ingredients ?? []).map((ing) => ({
            name: name(ing.ingredient),
            amount: ing.amount,
            amount_max: ing.amount_max ?? null,
            units: ing.units,
            optional: ing.optional ?? false,
            note: ingredientNote(ing.note, cocktail.zh?.ingredient_notes?.[ing.ingredient.catalog_id ?? ""]),
            substitutes: (ing.substitutes ?? []).map((sub) => ({
                name: name(sub.ingredient),
                amount: sub.amount,
                amount_max: sub.amount_max ?? null,
                units: sub.units,
            })),
        })),
    };
}
