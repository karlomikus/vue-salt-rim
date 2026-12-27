import type { Technique } from "@/composables/useBarLanguage";
import { jobFor } from "@/simulation/core/plan";
import { dispensing } from "@/simulation/core/engine";
import type { Formula } from "@/simulation/core/recipe";
import techniques from "@catalog/techniques.json";

export function featuredStep(recipe: Formula, skill?: Technique) {
    if (!skill) return 0;
    const rows = recipe.steps;
    if (skill === "layer" && !rows.some((s) => s.action === "layer")) return rows.findIndex((_, i) => jobFor(recipe, i).float);
    if (skill === "build") return rows.findIndex((row) => row.target === "glass" && ["transfer", "pour", "top", "layer"].includes(row.action));
    if (skill === "strain" && !rows.some((row) => row.action === "strain")) return rows.findIndex((row) => row.action === "doubleStrain");
    if (skill === "foam" && !rows.some((row) => row.action === "shake")) return rows.findIndex((row) => row.action === "dryShake");
    if (skill === "prep") {
        const ingredient = recipe.ingredients?.find((r) => r.ingredient.zh?.vessel === "juice");
        return rows.findIndex((row) => row.ingredient_id === ingredient?.ingredient.id && dispensing.includes(row.action));
    }
    return rows.findIndex((row) => row.action === techniques[skill].action);
}

export function demonstrationRange(recipe: Formula, skill?: Technique): [number, number] {
    const focus = featuredStep(recipe, skill);
    if (focus === -1) return [-1, -1];
    const actions = recipe.steps.map((row) => row.action);
    if (skill === "reverseDryShake") return [Math.max(0, actions.lastIndexOf("shake", focus)), focus];
    if (skill === "dryShake" && actions.indexOf("shake") > focus) return [focus, actions.indexOf("shake")];
    if (skill === "build") {
        const last = recipe.steps.reduce((end, s, i) => (s.target === "glass" && ["stir", "transfer", "pour", "top", "layer"].includes(s.action) ? i : end), focus);
        return [focus, last];
    }
    if (skill === "layer") return [focus, Math.max(focus, actions.lastIndexOf("layer"))];
    return [focus, focus];
}
