import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { academyCopy, translations, type TermGroup } from "@/locales/content";
import terms from "@catalog/terms.json";
import techniques from "@catalog/techniques.json";
import gear from "@catalog/gear.json";
import { unitHandler, type UnitIngredient } from "./useUnits";

type Entity = { name: string; catalog_id?: string | null; zh?: { name?: string } | null; name_zh?: string | null };
type Item = { en: string };
type CopyKey = "description" | "instructions" | "garnish";
type LocalCopy = Partial<Record<CopyKey, string | null>>;
export type Technique = keyof typeof techniques;
export const bases = ["gin", "vodka", "rum", "tequila", "mezcal", "whiskey", "brandy"];
export const flavorEnglish: Record<string, string> = {
    甜味: "Sweet",
    酸味: "Sour",
    苦味: "Bitter",
    咸味: "Salty",
    鲜味: "Umami",
    果香: "Fruity",
    柑橘: "Citrus",
    花香: "Floral",
    草本香: "Herbal",
    烟熏: "Smoky",
    香料: "Spiced",
    清爽: "Refreshing",
    浓郁: "Rich",
    奶油质感: "Creamy",
    气泡: "Sparkling",
    咖啡: "Coffee",
    坚果: "Nutty",
    可可: "Cocoa",
    干爽: "Dry",
    热带水果: "Tropical",
    木香: "Woody",
    焦糖: "Caramel",
    麦芽: "Malty",
    薄荷: "Mint",
    酒感: "Spirit-forward",
    无酒精: "Alcohol-free",
};

const gearTerms = { ...gear.glasses, ...gear.utensils, ...gear.methods };
const localizedGear = computed(() => {
    const copy = academyCopy.value?.gear;
    return copy ? { ...copy.glasses, ...copy.utensils, ...copy.methods } : gearTerms;
});
const ingredientName = (original: string) => translations.value?.ingredientNames.get(original) ?? original;
const gearCopy = (en: string) => localizedGear.value[en as keyof typeof gear.glasses | keyof typeof gear.utensils];

export function useBarLanguage() {
    const { t, locale } = useI18n({ useScope: "global" });
    const zh = computed(() => locale.value === "zh-CN");
    const separator = computed(() => (zh.value ? "、" : ", "));
    const gearName = (en: string) => Object.hasOwn(localizedGear.value, en) ? localizedGear.value[en as keyof typeof gearTerms].name : en;
    function name(e: Entity) {
        if (zh.value) return e.zh?.name || e.name_zh || e.name;
        if (e.zh && "model" in e.zh) return gearName(e.name);
        if (e.catalog_id) {
            const data = translations.value;
            return data && data.original.ingredients[e.catalog_id]?.name === e.name ? data.terms.ingredients[e.catalog_id]! : e.name;
        }
        return e.name_zh || e.zh ? ingredientName(e.name) : e.name;
    }
    function text(e: LocalCopy & { name?: string; catalog_id?: string | null; zh?: (LocalCopy & { model?: string }) | null; description_zh?: string | null }, key: CopyKey) {
        const original = e[key] || "";
        if (zh.value) return e.zh?.[key] || (key === "description" && e.description_zh) || original;
        const data = translations.value;
        const id = e.catalog_id;
        if (!data || !original) return original;
        if (key === "description" && e.name && e.zh && "model" in e.zh && data.original.gear[e.name] === original) {
            return gearCopy(e.name).description;
        }
        if (!id) return (e.zh || e.description_zh) ? data.publicText.get(original.trim()) ?? original : original;
        // A bar may edit imported content. Only translate fields that still match their source.
        const group = Object.hasOwn(data.original.ingredients, id) ? "ingredients" : "cocktails";
        const source: LocalCopy | undefined = data.original[group][id];
        const entry: LocalCopy | undefined = data.catalog[group][id];
        return source?.[key]?.trim() === original.trim() ? entry?.[key] || original : original;
    }
    function ingredientNote(note?: string | null, chinese?: string | null) {
        if (zh.value && chinese) return chinese;
        return note ? translations.value?.catalog.notes[note] ?? note : "";
    }
    function shortNames(e: { short_ingredients?: string[] | null; short_ingredients_zh?: string[] | null }) {
        return zh.value && e.short_ingredients_zh ? e.short_ingredients_zh : (e.short_ingredients ?? []).map(ingredientName);
    }
    const term = (key: string, group: TermGroup) => {
        const table: Record<string, string> | undefined = zh.value ? terms[group] : translations.value?.terms[group];
        return table && Object.hasOwn(table, key) ? table[key]! : key;
    };
    const categoryPath = (path: string) => path.split(/\s*>\s*/).map((k) => term(k, "categories")).join(" › ");
    function categoryName(e: { zh?: { category?: string | null } | null; hierarchy?: { path_to_self?: string | null; ancestors?: Entity[] | null } }) {
        if (zh.value && e.zh?.category) return e.zh.category;
        return e.hierarchy?.ancestors?.map(name).join(" › ") || categoryPath(e.hierarchy?.path_to_self || "");
    }
    const tech = (k: string) => (academyCopy.value?.techniques ?? techniques)[k as Technique].name;
    const itemName = (e: Item) => gearName(e.en);
    const flavor = (k: string) => (zh.value || !flavorEnglish[k] ? k : t("learn.palate." + flavorEnglish[k]));
    const measured = (row: UnitIngredient, units: string, scale = 1) => {
        const result = unitHandler.print(row, units, scale);
        if (!row.units || unitHandler.isUnitConvertable(row.units)) return result;
        const u = row.units.toLowerCase();
        // Only localize the suffix. A source unit of "1" can also occur in the amount.
        return (result.slice(0, -u.length) + term(u, "units")).trim();
    };
    const qty = (p: { amount: number; units: string; amountMax?: number | null; amount_max?: number | null }, convert = p.units) => {
        const max = p.amountMax ?? p.amount_max;
        if (!p.amount && !max) return p.units === "topup" ? term("topup", "units") : t("learn.optionalQty");
        if (unitHandler.isUnitConvertable(p.units)) return unitHandler.print({ amount: p.amount, units: p.units, amount_max: max }, convert);
        const u = term(p.units, "units");
        return String(Number(p.amount.toFixed(3))) + (max ? "–" + max : "") + " " + u;
    };
    return { zh, locale, separator, categoryName, categoryPath, shortNames, ingredientNote, gearCopy, name, itemName, text, gearName, term, tech, flavor, qty, measured, t };
}
