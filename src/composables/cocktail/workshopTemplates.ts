import { unitHandler } from "@/composables/useUnits";
import type { components } from "@/api/api";

type CocktailMethod = components["schemas"]["CocktailMethod"];

export interface WorkshopTemplateIngredient {
    /** Optional template role of this slot, e.g. base, acid, sweetener */
    role: string | null;
    /** Amount in the template's own units */
    amount: number;
    units: string;
    optional?: boolean;
}

export interface WorkshopTemplate {
    key: string;
    nameKey: string;
    descriptionKey: string;
    /** Canonical method name used to match one of the bar's cocktail methods */
    method: string;
    ingredients: WorkshopTemplateIngredient[];
}

/**
 * Classic recipe templates. Amounts are expressed in ml (or non-convertible
 * units such as "dash") and converted to the user's default unit on apply.
 */
export const WORKSHOP_TEMPLATES: WorkshopTemplate[] = [
    {
        key: "sour",
        nameKey: "workshop.template.sour",
        descriptionKey: "workshop.template.sour-desc",
        method: "Shake",
        ingredients: [
            { role: "base", amount: 60, units: "ml" },
            { role: "acid", amount: 30, units: "ml" },
            { role: "sweetener", amount: 22.5, units: "ml" },
        ],
    },
    {
        key: "daisy",
        nameKey: "workshop.template.daisy",
        descriptionKey: "workshop.template.daisy-desc",
        method: "Shake",
        ingredients: [
            { role: "base", amount: 45, units: "ml" },
            { role: "acid", amount: 22.5, units: "ml" },
            { role: "sweetener", amount: 15, units: "ml" },
            { role: "modifier", amount: 15, units: "ml" },
        ],
    },
    {
        key: "negroni",
        nameKey: "workshop.template.negroni",
        descriptionKey: "workshop.template.negroni-desc",
        method: "Stir",
        ingredients: [
            { role: "base", amount: 30, units: "ml" },
            { role: "bitter", amount: 30, units: "ml" },
            { role: "modifier", amount: 30, units: "ml" },
        ],
    },
    {
        key: "last_word",
        nameKey: "workshop.template.last-word",
        descriptionKey: "workshop.template.last-word-desc",
        method: "Shake",
        ingredients: [
            { role: "base", amount: 22.5, units: "ml" },
            { role: "acid", amount: 22.5, units: "ml" },
            { role: "sweetener", amount: 22.5, units: "ml" },
            { role: "modifier", amount: 22.5, units: "ml" },
        ],
    },
    {
        key: "old_fashioned",
        nameKey: "workshop.template.old-fashioned",
        descriptionKey: "workshop.template.old-fashioned-desc",
        method: "Stir",
        ingredients: [
            { role: "base", amount: 60, units: "ml" },
            { role: "sweetener", amount: 7.5, units: "ml" },
            { role: "bitters", amount: 2, units: "dash" },
        ],
    },
    {
        key: "martini_manhattan",
        nameKey: "workshop.template.martini-manhattan",
        descriptionKey: "workshop.template.martini-manhattan-desc",
        method: "Stir",
        ingredients: [
            { role: "base", amount: 60, units: "ml" },
            { role: "modifier", amount: 30, units: "ml" },
            { role: "bitters", amount: 1, units: "dash" },
        ],
    },
    {
        key: "highball",
        nameKey: "workshop.template.highball",
        descriptionKey: "workshop.template.highball-desc",
        method: "Build",
        ingredients: [
            { role: "base", amount: 45, units: "ml" },
            { role: "mixer", amount: 120, units: "ml" },
        ],
    },
];

export function getTemplate(key: string): WorkshopTemplate | undefined {
    return WORKSHOP_TEMPLATES.find((template) => template.key === key);
}

/**
 * Converts a template amount to the user's default unit. Non-convertible
 * units (dash, barspoon, ...) are returned unchanged.
 */
export function convertTemplateAmount(amount: number, units: string, defaultUnit: string): number {
    if (units !== "ml" || defaultUnit === "ml" || !defaultUnit) {
        return amount;
    }

    const converted = unitHandler.convertFromTo("ml", amount, defaultUnit);

    return Math.round(converted * 1000) / 1000;
}

export interface TemplateIngredientRow {
    ingredient_id: null;
    amount: number;
    units: string;
    optional: boolean;
    sort: number;
}

/**
 * Builds unfilled ingredient rows for a template, converting ml amounts to
 * the user's default unit where possible.
 */
export function templateIngredientRows(template: WorkshopTemplate, defaultUnit: string): TemplateIngredientRow[] {
    return template.ingredients.map((templateIngredient, index) => {
        const units = templateIngredient.units === "ml" && defaultUnit ? defaultUnit : templateIngredient.units;

        return {
            ingredient_id: null,
            amount: convertTemplateAmount(templateIngredient.amount, templateIngredient.units, defaultUnit),
            units: units,
            optional: templateIngredient.optional ?? false,
            sort: index + 1,
        };
    });
}

/**
 * Matches a canonical method name ("Shake", "Stir", ...) against the bar's
 * available cocktail methods, case-insensitively.
 */
export function matchMethodByName(methodName: string, methods: CocktailMethod[]): CocktailMethod | null {
    const normalized = methodName.trim().toLowerCase();

    return methods.find((method) => method.name.toLowerCase() === normalized) ?? null;
}
