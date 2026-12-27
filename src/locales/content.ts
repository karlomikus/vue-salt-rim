import { shallowRef } from "vue";
import type EnglishAcademy from "./academy/en-US.json";

type Dictionary = Record<string, string>;
export type TermGroup = "tags" | "units" | "categories" | "taste_descriptors" | "origins" | "taste_groups";
type Terms = Record<TermGroup | "ingredients", Dictionary>;
type Catalog = {
    ingredients: Record<string, { description?: string }>;
    cocktails: Record<string, { description?: string; instructions?: string; garnish?: string }>;
    notes: Dictionary;
};

type Original = Omit<Catalog, "ingredients"> & {
    gear: Dictionary;
    ingredients: Record<string, { name: string; description?: string }>;
};

const lessons = import.meta.glob<typeof EnglishAcademy>("./academy/*.json", { import: "default" });

export const academyCopy = shallowRef<typeof EnglishAcademy>();
export const translations = shallowRef<{
    terms: Terms;
    original: Original;
    publicText: Map<string, string>;
    catalog: Catalog;
    ingredientNames: Map<string, string>;
}>();

// Chinese extensions travel with the API and the original Salt Rim records are in English.
// Fetch only the selected language before changing the reactive locale.
export async function loadLanguage(language: string) {
    const lesson = lessons[`./academy/${language}.json`];
    const [academy, data] = await Promise.all([
        lesson?.(),
        language !== "en-US" && language !== "zh-CN" && Promise.all([
            import(`@catalog/vocabulary/${language}.json`).then((m): Terms => m.default),
            import("@catalog/translations/en-US.json").then((m): Original => m.default),
            import(`@catalog/translations/${language}.json`).then((m): Catalog => m.default),
        ]),
    ]);
    if (data) {
        const [terms, original, catalog] = data;
        // Salt Rim's menu items and public recipes omit catalog IDs. Match only
        // unchanged official text on those responses, using the same language pack.
        const publicText = new Map<string, string>();
        for (const group of ["ingredients", "cocktails"] as const) {
            for (const [id, fields] of Object.entries(catalog[group])) {
                const originalFields: Dictionary = original[group][id]!;
                for (const [key, value] of Object.entries(fields)) publicText.set(originalFields[key]!.trim(), value);
            }
        }
        const ingredientNames = new Map(Object.entries(original.ingredients).map(([id, row]) => [row.name, terms.ingredients[id]!]));
        translations.value = { terms, original, catalog, ingredientNames, publicText };
    } else {
        translations.value = undefined;
    }
    academyCopy.value = academy;
}
