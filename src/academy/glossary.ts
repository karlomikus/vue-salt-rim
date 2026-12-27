import type { RouteLocationRaw } from "vue-router";
import { computed } from "vue";
import { lessons } from "./reading";
import { flavorEnglish, useBarLanguage, type Technique } from "@/composables/useBarLanguage";
import { glassModels, tools } from "@/simulation/core/plan";
import techniques from "@catalog/techniques.json";
import terms from "@catalog/terms.json";

export const groups = {
    techniques: "learn.techniques",
    concepts: "school.concepts",
    glasses: "learn.glasses",
    tools: "learn.tools",
    units: "learn.unit",
    flavors: "learn.flavors",
};
export type Group = keyof typeof groups;
interface Entry {
    key?: string;
    name: string;
    en: string;
    group: Group;
    to: RouteLocationRaw;
    summary?: string;
    aliases?: string[];
}

const concepts: Entry[] = [
    { key: "base", group: "concepts", name: "基酒", en: "Base spirit", to: "/academy/chapter/start?lesson=3" },
    { key: "mixer", group: "concepts", name: "辅料", en: "Mixer", to: "/academy/chapter/mixers" },
    { key: "dilution", group: "concepts", name: "稀释", en: "Dilution", to: "/academy/chapter/ice?lesson=2" },
    { key: "abv", group: "concepts", name: "酒精体积分数", en: "Alcohol by volume", aliases: ["ABV", "酒精度"], to: "/academy/chapter/measure?lesson=5" },
    { key: "batch", group: "concepts", name: "预调", en: "Batching", to: "/academy/chapter/measure?lesson=4" },
    { key: "mocktail", group: "concepts", name: "无酒精鸡尾酒", en: "Mocktail", aliases: ["无酒精饮品"], to: "/academy/chapter/zero" },
    { key: "variation", group: "concepts", name: "变体", en: "Variation", to: "/academy/chapter/flavor?lesson=5" },
];
const aliases: Record<string, string[]> = {
    build: ["兑和法", "Building"],
    stir: ["调和法", "Stirring"],
    blend: ["搅和法", "Blending"],
    shake: ["摇和法", "Shaking"],
    express: ["挤压果皮释放精油"],
    doubleStrain: ["Fine strain"],
    rocks: ["Old fashioned glass", "Rocks glass"],
    "nick-nora": ["Nick & Nora"],
    boston: ["Boston shaker"],
    fine: ["Fine strainer"],
    press: ["Citrus press"],
};
const units = new Map<string, string[]>();
for (const [code, name] of Object.entries(terms.units)) {
    // These raw source values describe preparation or a missing unit.
    if (["1", "strong", "hand-whipped"].includes(code)) continue;
    const names = units.get(name) ?? [];
    names.push(code);
    units.set(name, names);
}
const dictionary: Entry[] = [
    ...Object.entries(techniques).map(([id, skill]) => ({
        key: id,
        group: "techniques" as const,
        name: skill.name,
        en: skill.en,
        aliases: aliases[id],
        summary: skill.definition,
        to: "/academy/technique/" + id,
    })),
    ...concepts,
    ...[...glassModels, ...tools].map((g): Entry => ({
        group: "capacity" in g ? "glasses" : "tools",
        name: g.name,
        en: g.en,
        aliases: aliases[g.model],
        summary: g.description,
        to: "/academy/gear/" + g.model,
    })),
    ...[...units].map(([name, names]): Entry => ({
        group: "units",
        name,
        en: names[0]!,
        aliases: names.slice(1),
        to: "/academy/chapter/measure?lesson=" + (["毫升", "厘升", "液体盎司", "升"].includes(name) ? 1 : 2),
    })),
    ...terms.flavors.map((name): Entry => ({
        group: "flavors",
        name,
        en: flavorEnglish[name]!,
        to: { name: "cocktails", query: { "filter[flavor]": name } },
    })),
];

export function useGlossary() {
    const { t, term, flavor, gearCopy } = useBarLanguage();
    const entries = computed(() => dictionary.map((row): Entry => {
        let name: string;
        let summary: string | undefined;
        switch (row.group) {
            case "concepts":
                name = t("school.concept." + row.key + ".title");
                summary = t("school.concept." + row.key + ".summary");
                break;
            case "techniques": {
                const technique = lessons.value[row.key as Technique];
                name = technique.name;
                summary = technique.definition;
                break;
            }
            case "glasses":
            case "tools":
                name = gearCopy(row.en).name;
                summary = gearCopy(row.en).description;
                break;
            case "units":
                name = term(row.en, "units");
                break;
            case "flavors":
                name = flavor(row.name);
                break;
        }
        return { ...row, name, summary, aliases: [row.name, ...(row.aliases ?? [])] };
    }));
    return (input: string, group?: Group) => findTerms(input, group, entries.value);
}

export function findTerms(input: string, group?: Group, entries = dictionary) {
    const key = input.trim().toLowerCase();
    const rows = group ? entries.filter((row) => row.group === group) : entries;
    if (!key) return rows;
    const starts: Entry[] = [],
        exact: Entry[] = [],
        rest: Entry[] = [];
    for (const row of rows) {
        const names = [row.name, row.en, ...(row.aliases ?? [])].map((s) => s.toLowerCase());
        if (names.includes(key)) exact.push(row);
        else if (names.some((name) => name.startsWith(key))) starts.push(row);
        else if (names.some((name) => name.includes(key))) rest.push(row);
    }
    return [...exact, ...starts, ...rest];
}
