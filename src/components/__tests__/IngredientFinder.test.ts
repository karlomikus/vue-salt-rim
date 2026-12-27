// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import IngredientFinder from "../IngredientFinder.vue";

vi.mock("@/composables/useBarLanguage", () => ({
    useBarLanguage: () => ({ t: (key: string) => key, name: (item: { name: string }) => item.name }),
}));
vi.mock("@/AppState", () => ({ default: class { bar = { id: 1 }; } }));
vi.mock("@/api/BarAssistantClient", () => ({
    default: {
        getIngredients: vi.fn<() => Promise<{ data: never[] }>>().mockResolvedValue({ data: [] }),
        saveIngredient: vi.fn<() => Promise<number>>(),
        getIngredient: vi.fn<() => Promise<{ data: null }>>(),
    },
}));
vi.mock("@/composables/toast", () => ({
    useSaltRimToast: () => ({ default: vi.fn<(message: string) => void>(), error: vi.fn<(message: string) => void>() }),
}));

let wrapper: VueWrapper | undefined;
let outsideInput: HTMLInputElement | undefined;

afterEach(() => {
    wrapper?.unmount();
    outsideInput?.remove();
    vi.unstubAllGlobals();
});

test("focuses the search input on mount without stealing focus on re-render", async () => {
    vi.stubGlobal("srConfig", { MEILISEARCH_URL: "" });
    outsideInput = document.createElement("input");
    document.body.appendChild(outsideInput);

    wrapper = mount(IngredientFinder, {
        attachTo: document.body,
        props: { selectedIngredients: [] },
        global: { stubs: { CatalogSearchHit: true } },
    });
    await flushPromises();
    await nextTick();

    const searchInput = wrapper.get('input[type="search"]').element as HTMLInputElement;
    expect(document.activeElement).toBe(searchInput);

    outsideInput.focus();
    expect(document.activeElement).toBe(outsideInput);

    await wrapper.setProps({ selectedIngredients: [1] });
    await nextTick();

    expect(document.activeElement).toBe(outsideInput);
});
