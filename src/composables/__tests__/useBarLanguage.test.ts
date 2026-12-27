// @vitest-environment jsdom
import { afterEach, expect, test } from "vitest";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { loadLanguage } from "@/locales/content";
import source from "@catalog/translations/en-US.json";
import french from "@catalog/translations/fr-FR.json";
import glossary from "@catalog/vocabulary/fr-FR.json";
import lessons from "@/locales/academy/fr-FR.json";
import { useBarLanguage } from "../useBarLanguage";

enableAutoUnmount(afterEach);

async function setup() {
    const i18n = createI18n({ legacy: false, locale: "fr-FR" });
    await loadLanguage("fr-FR");
    let language!: ReturnType<typeof useBarLanguage>;
    mount({
        setup() {
            language = useBarLanguage();
            return () => null;
        },
    }, { global: { plugins: [i18n] } });
    async function select(locale: string) {
        await loadLanguage(locale);
        i18n.global.locale.value = locale;
    }
    return { ...language, select };
}

test("a translated field belongs to its original recipe and never replaces a bar edit", async () => {
    const { text } = await setup();
    const recipe = { catalog_id: "margarita", ...source.cocktails.margarita };
    expect(text(recipe, "instructions")).toBe(french.cocktails.margarita.instructions);
    expect(text({ ...recipe, instructions: "Notre préparation" }, "instructions")).toBe("Notre préparation");
    expect(text({ description: recipe.description }, "description")).toBe(recipe.description);
    expect(text({ description: recipe.description, description_zh: "酒吧酒单" }, "description")).toBe(french.cocktails.margarita.description);
    expect(text({ ...recipe, catalog_id: null, zh: { description: "介绍" } }, "garnish")).toBe(french.cocktails.margarita.garnish);
    const glass = { name: "Margarita", zh: { name: "玛格丽特杯", model: "margarita" }, description: source.gear.Margarita };
    expect(text(glass, "description")).toBe(lessons.gear.glasses.Margarita.description);
    expect(text({ ...glass, description: "Mon verre" }, "description")).toBe("Mon verre");
});

test("changing language clears previous ingredient, equipment and technique labels", async () => {
    const { name, tech, text, shortNames, gearName, select } = await setup();
    const id = "lime-juice";
    const item = { ...source.ingredients[id], catalog_id: id, zh: { name: "青柠汁", description: "青柠榨汁" } };
    const searchRow = { short_ingredients: [item.name], short_ingredients_zh: [item.zh.name] };
    expect(shortNames(searchRow)).toEqual([glossary.ingredients[id]]);
    expect(name(item)).toBe(glossary.ingredients[id]);
    expect(name({ ...item, name: "Maison" })).toBe("Maison");
    expect(gearName("Shaker")).toBe(lessons.gear.utensils.Shaker.name);
    expect(tech("shake")).toBe(lessons.techniques.shake.name);
    await select("zh-CN");
    expect(name(item)).toBe("青柠汁");
    expect(text(item, "description")).toBe("青柠榨汁");
    expect(shortNames(searchRow)).toEqual(["青柠汁"]);
    expect(tech("shake")).toBe("摇和");
    await select("en-US");
    expect(shortNames(searchRow)).toEqual([item.name]);
    expect(name(item)).toBe(item.name);
    expect(tech("shake")).toBe("Shake");
    expect(text(item, "description")).toBe(item.description);
});
