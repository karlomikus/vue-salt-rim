import { expect, test } from "vitest";
import qs from "qs";
import { catalogQuery, filterEnabled } from "../useCatalogQuery";
import { readCatalogFilters, writeCatalogFilters } from "../cocktail/useCatalogFilters";

test("route links, history navigation and pasted URLs decode to the same combined filters", () => {
    const filters = { difficulty: "1,2", technique: "shake", flavor: "酸味", tool: "Bar spoon", base: "gin", catalog_id: "negroni,gin-tonic" };
    const flat = Object.fromEntries(Object.entries(filters).map(([key, value]) => ["filter[" + key + "]", value]));
    for (const query of [qs.stringify(flat), qs.stringify({ filter: filters })]) {
        const result = catalogQuery("/cocktails?" + query + "#collection");
        expect(result.filter).toEqual(filters);
        const selected = readCatalogFilters(result.filter as typeof filters);
        expect(selected.difficulty).toEqual(["1", "2"]);
        expect(writeCatalogFilters(selected)).toEqual(filters);
        selected.tool = [];
        expect(writeCatalogFilters(selected)).not.toHaveProperty("tool");
    }
});

test("typed numeric difficulty and inactive boolean filters survive query parsing", () => {
    expect(readCatalogFilters({ difficulty: 2 }).difficulty).toEqual(["2"]);
    expect(catalogQuery("/ingredients")).toEqual({});
    expect(catalogQuery("/ingredients?filter[name]=A%3FB#ingredient")).toEqual({ filter: { name: "A?B" } });
    expect(["1", "true", "false", "0", undefined].map(filterEnabled)).toEqual([true, true, false, false, false]);
});
