import { describe, it, expect } from "vitest";
import { WORKSHOP_TEMPLATES, getTemplate, convertTemplateAmount, templateIngredientRows, matchMethodByName } from "./../workshopTemplates";

describe("workshopTemplates", () => {
    it("exposes the classic templates", () => {
        const keys = WORKSHOP_TEMPLATES.map((template) => template.key);

        expect(keys).toEqual(["sour", "daisy", "negroni", "last_word", "old_fashioned", "martini_manhattan", "highball"]);
    });

    it("finds a template by key", () => {
        expect(getTemplate("sour")?.method).toBe("Shake");
        expect(getTemplate("unknown")).toBeUndefined();
    });

    it("keeps ml amounts when the default unit is ml", () => {
        expect(convertTemplateAmount(60, "ml", "ml")).toBe(60);
    });

    it("converts ml template amounts to cl", () => {
        expect(convertTemplateAmount(60, "ml", "cl")).toBe(6);
    });

    it("converts ml template amounts to oz", () => {
        expect(convertTemplateAmount(30, "ml", "oz")).toBe(1);
    });

    it("leaves non-convertible template units untouched", () => {
        expect(convertTemplateAmount(2, "dash", "oz")).toBe(2);
    });

    it("builds unfilled rows sorted by template order", () => {
        const template = getTemplate("sour")!;
        const rows = templateIngredientRows(template, "ml");

        expect(rows).toHaveLength(3);
        expect(rows.map((row) => row.amount)).toEqual([60, 30, 22.5]);
        expect(rows.map((row) => row.sort)).toEqual([1, 2, 3]);
        expect(rows.every((row) => row.ingredient_id === null)).toBe(true);
        expect(rows.every((row) => row.units === "ml")).toBe(true);
    });

    it("builds rows in the user's default unit", () => {
        const template = getTemplate("sour")!;
        const rows = templateIngredientRows(template, "cl");

        expect(rows.map((row) => row.amount)).toEqual([6, 3, 2.25]);
    });

    it("matches bar methods case-insensitively by name", () => {
        const methods = [
            { id: 1, name: "Shake & Strain", description: null, dilution_percentage: 20 },
            { id: 2, name: "stir", description: null, dilution_percentage: 0 },
        ];

        expect(matchMethodByName("shake & strain", methods)?.id).toBe(1);
        expect(matchMethodByName("Stir", methods)?.id).toBe(2);
        expect(matchMethodByName("Build", methods)).toBeNull();
    });
});
