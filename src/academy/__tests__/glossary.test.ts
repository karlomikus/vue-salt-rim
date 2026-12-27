// @vitest-environment jsdom
import { expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import { createI18n } from "vue-i18n";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { findTerms } from "../glossary";

it("keeps non-unit source annotations out of the measurement dictionary", () => {
    const codes = findTerms("", "units").flatMap((e) => [e.en, ...(e.aliases ?? [])]);
    expect(codes).toContain("part");
    expect(codes).toContain("parts");
    expect(codes).not.toContain("1");
    expect(codes).not.toContain("strong");
    expect(codes).not.toContain("hand-whipped");
    expect(findTerms("调和法")[0]?.name).toBe("搅拌");
});

it("localizes the raw unit after scaling without overwriting a numeric amount", () => {
    const i18n = createI18n({ legacy: false, locale: "zh-CN" });
    let language!: ReturnType<typeof useBarLanguage>;
    const wrapper = mount(
        {
            setup() {
                language = useBarLanguage();
                return () => null;
            },
        },
        { global: { plugins: [i18n] } },
    );
    const { measured, qty } = language;
    const egg = { amount: 1, units: "1" };
    expect(measured(egg, "ml")).toBe("1 （单位待核，原注 1）");
    expect(measured(egg, "ml", 1.5)).toBe("1.5 （单位待核，原注 1）");
    expect(measured(egg, "ml")).toBe(qty(egg));
    expect(measured({ amount: 1, units: "strong" }, "oz")).toBe("1 份（浓，体积未标）");
    expect(qty({ amount: 1, units: "hand-whipped" })).toBe("1 份（手打，体积未标）");
    i18n.global.locale.value = "en-US";
    expect(measured(egg, "ml")).toBe("1 1");
    expect(qty({ amount: 1, units: "strong" })).toBe("1 strong");
    wrapper.unmount();
});
