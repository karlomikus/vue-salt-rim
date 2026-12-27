import { computed } from "vue";
import gear from "@catalog/gear.json";
import terms from "@catalog/terms.json";
import techniques from "@catalog/techniques.json";
import { bases, useBarLanguage } from "../useBarLanguage";

// Filter values use catalog IDs or canonical names. Translations are labels only.
const fields = ["difficulty", "base", "technique", "flavor", "tool", "simulation", "utensil_id", "catalog_id"] as const;
export type CatalogField = (typeof fields)[number];
export type CatalogFilters = Record<CatalogField, string[]>;

export function readCatalogFilters(filter?: Partial<Record<CatalogField, string | number>>): CatalogFilters {
    return Object.fromEntries(
        fields.map((key) => {
            const raw = filter?.[key];
            return [key, raw == null ? [] : String(raw).split(",").filter(Boolean)];
        }),
    ) as CatalogFilters;
}

export function writeCatalogFilters(filters: CatalogFilters) {
    return Object.fromEntries(fields.filter((key) => filters[key].length).map((key) => [key, filters[key].join(",")]));
}

export function useCatalogFilters() {
    const { gearName, tech, flavor, t } = useBarLanguage();
    const choices = (keys: string[], format: (value: string) => string) => keys.map((key, index) => ({ id: index, value: key, name: format(key) }));
    const facets = computed(
        () =>
            [
                { id: "difficulty", title: t("learn.difficulty"), items: choices(["1", "2", "3"], (value) => t("learn.d" + value)) },
                { id: "base", title: t("learn.bases"), items: choices(bases, (value) => t("learn.base." + value)) },
                { id: "technique", title: t("learn.techniques"), items: choices(Object.keys(techniques), tech) },
                { id: "flavor", title: t("learn.flavors"), items: choices(terms.flavors, flavor) },
                {
                    id: "tool",
                    title: t("learn.tools"),
                    items: choices(Object.keys(gear.utensils), gearName),
                },
                { id: "simulation", title: t("catalogBrowse.simulation"), items: choices(["guided", "assisted", "manual"], (value) => t("learn.simulation." + value)) },
            ] as const,
    );

    return facets;
}
