// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { mount, RouterLinkStub, type VueWrapper } from "@vue/test-utils";
import MobileBottomNav from "../MobileBottomNav.vue";
import Drawer from "../../Drawer.vue";
import { barBus } from "@/composables/eventBus";
import { nextTick } from "vue";

vi.mock("vue-i18n", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("vue-router", () => ({ useRoute: () => ({ path: "/", name: "home", fullPath: "/" }) }));

let wrapper: VueWrapper | undefined;

beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () {
        this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close = function () {
        this.removeAttribute("open");
    };
    localStorage.clear();
    localStorage.setItem("_salt_rim", JSON.stringify({ bar: { id: 1, settings: { academy_enabled: true }, access: { role_id: 4 } } }));
});

afterEach(() => {
    wrapper?.unmount();
});

function mountNav() {
    wrapper = mount(MobileBottomNav, {
        attachTo: document.body,
        global: { stubs: { RouterLink: RouterLinkStub, Teleport: true } },
    });
    return wrapper;
}

test("renders the five primary tabs", () => {
    const nav = mountNav();

    expect(nav.findAll(".bottom-nav__item")).toHaveLength(5);
    expect(nav.findAll(".bottom-nav__label").map((label) => label.text())).toEqual([
        "bars.bar",
        "cocktail.cocktails",
        "ingredient.ingredients",
        "shopping",
        "more",
    ]);
});

test("does not render without an active bar", () => {
    localStorage.setItem("_salt_rim", JSON.stringify({ bar: {} }));
    const nav = mountNav();

    expect(nav.find(".bottom-nav").exists()).toBe(false);
});

test("opens the more sheet with overflow destinations", async () => {
    const nav = mountNav();
    const moreButton = nav.get("button");

    expect(nav.findComponent(Drawer).props("modelValue")).toBe(false);
    expect(nav.findAll(".more-nav__item").map((item) => item.text())).toEqual(["learn.academy", "collections.title", "calculators.title", "settings"]);

    await moreButton.trigger("click");

    expect(moreButton.attributes("aria-expanded")).toBe("true");
    expect(nav.findComponent(Drawer).props("modelValue")).toBe(true);
});

test("shows the menu destination to admins", () => {
    localStorage.setItem("_salt_rim", JSON.stringify({ bar: { id: 1, settings: { academy_enabled: true }, access: { role_id: 1 } } }));
    const nav = mountNav();

    expect(nav.findAll(".more-nav__item").map((item) => item.text())).toEqual(["learn.academy", "collections.title", "menu.title", "calculators.title", "settings"]);
});

test("the academy entry follows the selected bar after an edit", async () => {
    const nav = mountNav();
    const labels = () => nav.findAll(".more-nav__item").map((item) => item.text());
    const bar = { id: 1, settings: { academy_enabled: false }, access: { role_id: 4 } };
    barBus.emit("barUpdated", bar);
    await nextTick();
    expect(labels()).toEqual(["collections.title", "calculators.title", "settings"]);
    barBus.emit("barUpdated", { ...bar, settings: { academy_enabled: true } });
    await nextTick();
    expect(labels()).toContain("learn.academy");
});
