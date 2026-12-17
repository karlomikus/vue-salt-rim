// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import CocktailDetailsFacts from "../CocktailDetailsFacts.vue";
import enUS from "@/locales/messages/en-US.json";

// The rating widget talks to the API; this test is only about the facts list.
vi.mock("@/components/RatingActions.vue", () => ({ default: { template: "<span />" } }));

function methodText(name: string) {
    const i18n = createI18n({ legacy: false, locale: "en-US", messages: { "en-US": enUS }, missingWarn: false, fallbackWarn: false });
    const wrapper = mount(CocktailDetailsFacts, {
        props: { cocktail: { id: 1, method: { id: 7, name } } as never },
        global: { plugins: [i18n], stubs: { RouterLink: { template: "<a><slot /></a>" } } },
    });
    const text = wrapper.findAll("dd").at(-1)?.text();
    wrapper.unmount();
    return text;
}

test("shows a default method translated", () => {
    expect(methodText("Shake")).toBe(enUS.method.Shake);
});

test("shows a bar's own method by its name, not as a translation key", () => {
    expect(methodText("Throw")).toBe("Throw");
});
