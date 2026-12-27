import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { effectScope, nextTick } from "vue";
import { useCatalogSearch } from "../useCatalogSearch";

const api = vi.hoisted(() => ({
    getBar: vi.fn<(id: number) => Promise<{ data: { search_token: string | null } }>>(),
    getCocktails: vi.fn<(params: Record<string, unknown>) => Promise<unknown>>(),
    getIngredients: vi.fn<(params: Record<string, unknown>) => Promise<unknown>>(),
    multiSearch: vi.fn<(body: { queries: unknown[] }, options: { signal: AbortSignal }) => Promise<unknown>>(),
}));

vi.mock("@/api/BarAssistantClient", () => ({ default: api }));
vi.mock("@/AppState", () => ({
    default: class {
        bar = { id: 18, search_host: "/search" };
    },
}));
vi.mock("meilisearch", () => ({
    Meilisearch: class {
        multiSearch = api.multiSearch;
    },
}));

let scope: ReturnType<typeof effectScope>;

beforeEach(() => {
    scope = effectScope();
    vi.useFakeTimers();
    vi.stubGlobal("window", { srConfig: { MEILISEARCH_URL: "/search" }, setTimeout: globalThis.setTimeout });
    api.getBar.mockResolvedValue({ data: { search_token: "synthetic" } });
});

afterEach(() => {
    scope.stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetAllMocks();
});

async function flush() {
    await nextTick();
    await vi.advanceTimersByTimeAsync(225);
    await vi.dynamicImportSettled();
}

test("instant search debounces typing and ranks exact translated aliases ahead of related cocktails", async () => {
    const hits = [{ name: "Garden Gin and Tonic" }, { name: "Gin & Tonic", zh: { name: "金汤力", aliases: ["Gin and Tonic"] } }, { name: "Other" }];
    api.multiSearch.mockResolvedValue({ results: [{ indexUid: "cocktails", hits, estimatedTotalHits: 5 }] });
    const model = scope.run(() => useCatalogSearch("cocktails", 3))!;
    model.query.value = "gin";
    model.query.value = "gin AND tonic ";
    await flush();
    expect(api.multiSearch).toHaveBeenCalledTimes(1);
    expect(api.multiSearch.mock.calls[0]?.[0].queries).toMatchObject([{ indexUid: "cocktails", q: "gin AND tonic", limit: 3 }]);
    expect(model.matches.value.cocktails.map((row) => row.name)).toEqual(["Gin & Tonic", "Garden Gin and Tonic", "Other"]);
    expect(model.matches.value.totals.cocktails).toBe(5);
    expect(model.loading.value).toBe(false);
    expect(api.getCocktails).not.toHaveBeenCalled();
});

test("when the search server is unreachable the native API returns bilingual ingredients and scoped results", async () => {
    api.multiSearch.mockRejectedValue(new Error("unreachable"));
    api.getIngredients.mockResolvedValue({
        data: [{ name: "Gin", zh: { name: "金酒" }, hierarchy: { path_to_self: "Spirits" }, strength: 40 }],
        meta: { total: 23 },
    });
    const model = scope.run(() => useCatalogSearch("ingredients", 5, "金酒"))!;
    await flush();
    expect(model.degraded.value).toBe(true);
    expect(model.failed.value).toBe(false);
    expect(api.getCocktails).not.toHaveBeenCalled();
    expect(api.getIngredients).toHaveBeenCalledWith(expect.objectContaining({ "filter[name]": "金酒", sort: "relevance" }));
    expect(model.matches.value.ingredients[0]).toMatchObject({ bar_id: 18, name: "Gin", zh: { name: "金酒" }, strength: 40 });
    expect(model.matches.value.totals.ingredients).toBe(23);
});

test("a late native response cannot replace results for a newer query", async () => {
    api.getBar.mockResolvedValue({ data: { search_token: null } });
    let finish!: (value: unknown) => void;
    api.getCocktails.mockReturnValueOnce(
        new Promise((resolve) => {
            finish = resolve;
        }),
    );
    api.getCocktails.mockResolvedValueOnce({ data: [{ name: "Margarita" }] });
    const model = scope.run(() => useCatalogSearch("cocktails", 5, "金酒"))!;
    await flush();
    model.query.value = "玛格丽特";
    await flush();
    finish({ data: [{ name: "Gin & Tonic" }] });
    await flush();
    expect(model.matches.value.cocktails[0]?.name).toBe("Margarita");
    expect(api.getBar).toHaveBeenCalledTimes(1);
});

test("closing the finder cancels pending work and retry refreshes its scoped search token", async () => {
    api.getBar.mockRejectedValueOnce(new Error("unavailable"));
    api.getCocktails.mockRejectedValueOnce(new Error("offline"));
    api.multiSearch.mockResolvedValue({ results: [{ indexUid: "cocktails", hits: [{ name: "Manhattan" }] }] });
    const model = scope.run(() => useCatalogSearch("cocktails", 5, "曼哈顿"))!;
    await flush();
    expect(model.failed.value).toBe(true);
    model.retry();
    await flush();
    expect(model.failed.value).toBe(false);
    expect(model.matches.value.cocktails[0]?.name).toBe("Manhattan");
    expect(api.getBar).toHaveBeenCalledTimes(2);
    model.query.value = "Margarita";
    await nextTick();
    scope.stop();
    await flush();
    expect(api.multiSearch).toHaveBeenCalledTimes(1);
});
