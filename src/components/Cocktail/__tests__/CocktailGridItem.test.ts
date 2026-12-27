// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { createI18n } from "vue-i18n";
import { createMemoryHistory, createRouter } from "vue-router";
import type { components } from "@/api/api";
import { loadLanguage } from "@/locales/content";
import enUS from "@/locales/messages/en-US.json";
import zhCN from "@/locales/messages/zh-CN.json";
import CocktailGridItem from "../CocktailGridItem.vue";

vi.mock("@/api/BarAssistantClient", () => ({ default: { getImageThumbUrl: (id: number) => "/thumb/" + id } }));
enableAutoUnmount(afterEach);

const cocktail = {
    slug: "margarita-1",
    name: "Margarita",
    zh: { name: "玛格丽特" },
    difficulty: 2,
    techniques: ["measure", "shake", "strain"],
    abv: 23.5,
    simulation: "guided",
    flavors: ["酸味", "果香"],
    tags: [{ name: "Classic" }],
    ingredients: [{ ingredient: { name: "Lime juice", zh: { name: "青柠汁" } } }],
    rating: { user: 4, average: 4.5 },
    is_favorited: true,
    in_bar_shelf: true,
    public_id: "shared",
    images: [
        { id: 8, sort: 2 },
        { id: 7, sort: 1, placeholder_hash: "!" },
    ],
} as components["schemas"]["Cocktail"];

async function renderCard() {
    const router = createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: "/", component: {} },
            { path: "/cocktails/:id", name: "cocktails.show", component: {} },
        ],
    });
    await router.push("/");
    await router.isReady();
    await loadLanguage("zh-CN");
    const i18n = createI18n({ legacy: false, locale: "zh-CN", messages: { "zh-CN": zhCN, "en-US": enUS } });
    const wrapper = mount(CocktailGridItem, { props: { cocktail }, global: { plugins: [router, i18n] } });
    return { wrapper, router, i18n };
}

test("the whole card has one native focusable link and every region leads only to the recipe", async () => {
    const { wrapper, router } = await renderCard();
    expect(wrapper.element.tagName).toBe("A");
    expect(wrapper.attributes("aria-label")).toBeUndefined();
    expect(wrapper.attributes("href")).toBe("/cocktails/margarita-1");
    expect((wrapper.element as HTMLAnchorElement).tabIndex).toBe(0);
    expect(wrapper.element.querySelector("a, button, [tabindex], [role=button], [role=link]")).toBeNull();
    const regions = [
        wrapper,
        wrapper.get("img"),
        wrapper.get("h2"),
        wrapper.get(".cocktail-grid-item__ingredients"),
        wrapper.get(".cocktail-grid-item__difficulty"),
        wrapper.get(".resource-rating"),
        ...wrapper.findAll(".cocktail-badge, .cocktail-grid-item__summary span, .chip"),
    ];
    for (const region of regions) {
        await region.trigger("click");
        await flushPromises();
        expect(router.currentRoute.value.fullPath).toBe("/cocktails/margarita-1");
        await router.replace("/");
    }
});

test("modifier clicks keep browser new-tab behavior", async () => {
    const { wrapper, router } = await renderCard();
    for (const modifier of ["ctrlKey", "metaKey"]) {
        let prevented = true;
        wrapper.element.addEventListener(
            "click",
            (event: Event) => {
                prevented = event.defaultPrevented;
                event.preventDefault(); // jsdom does not implement native navigation
            },
            { once: true },
        );
        await wrapper.get(".chip").trigger("click", { [modifier]: true });
        await flushPromises();
        expect(prevented).toBe(false);
        expect(router.currentRoute.value.fullPath).toBe("/");
    }
});

test("the recipe, ingredients and facts switch locale without a second name", async () => {
    const { wrapper, i18n } = await renderCard();
    expect(wrapper.get("h2").text()).toBe("玛格丽特");
    expect(wrapper.get("img").attributes("alt")).toBe("玛格丽特");
    expect(wrapper.findAll(".cocktail-badge")).toHaveLength(3);
    expect(wrapper.get(".resource-rating__alt").text()).toBe("4");
    for (const label of ["玛格丽特", "青柠汁", "摇和", "23.5%", "酸味", "经典"]) expect(wrapper.text()).toContain(label);
    expect(wrapper.text()).not.toMatch(/Margarita|Lime juice|分步模拟|辅助模拟/);

    await loadLanguage("en-US");
    i18n.global.locale.value = "en-US";
    await nextTick();
    expect(wrapper.get("h2").text()).toBe("Margarita");
    expect(wrapper.get("img").attributes("alt")).toBe("Margarita");
    for (const label of ["Margarita", "Lime juice", "Shake", "Sour", "Classic"]) expect(wrapper.text()).toContain(label);
    expect(wrapper.text()).not.toMatch(/玛格丽特|青柠汁|摇和|酸味|Guided|Assisted/);
});

test("thumbnail selection does not mutate the recipe and failed photos keep the same link", async () => {
    const { wrapper } = await renderCard();
    const img = wrapper.get("img");
    expect(img.attributes("src")).toBe("/thumb/7");
    expect(cocktail.images?.[0]?.id).toBe(8);
    await img.trigger("error");
    expect(img.attributes("src")).toBe("/no-cocktail.jpg");
    await wrapper.setProps({ cocktail: { ...cocktail, images: [], ingredients: [], abv: 0 } });
    expect(wrapper.get("img").attributes("src")).toBe("/no-cocktail.jpg");
    expect(wrapper.find(".cocktail-grid-item__ingredients").exists()).toBe(false);
    expect(wrapper.get(".cocktail-grid-item__summary").text()).toContain("0%");
    expect(wrapper.attributes("href")).toBe("/cocktails/margarita-1");
});
