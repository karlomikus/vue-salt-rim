import { useBarLanguage } from "./useBarLanguage";
import zhMessages from "@/locales/messages/zh-CN.json";
import type { Formula, Step } from "@/simulation/core/recipe";

// The API stores Chinese explanations, including an optional point suffix.
// Preserve the original assessment and localize only the presentation.
const keys = new Map(Object.entries(zhMessages.practice).map(([key, label]) => [label, key]));
function noticeKey(note: string) {
    if (keys.has(note)) return keys.get(note);
    if (/^步骤.*杯|^表列.*杯|^原表.*杯/.test(note)) return "glass";
    if (/蛋清.*(滴|毫升|单位)/.test(note)) return "egg";
    if (/开壶|气泡|密闭摇和/.test(note)) return "bubbles";
    if (/耐热|热饮/.test(note)) return "heat";
    if (/不计入液量/.test(note)) return "volume";
    if (/涮杯/.test(note)) return "rinse";
    if (/原料表|原表|正文与/.test(note)) return "mismatch";
}

export function usePracticeLanguage() {
    const { zh, t, ingredientNote } = useBarLanguage();
    function reason(source: string) {
        if (zh.value) return source;
        const [, label, score] = /^(.*?)(?:（\+(\d+)）)?$/u.exec(source)!;
        const key = keys.get(label!);
        return key ? t("practice." + key) + (score ? " (+" + score + ")" : "") : t("learn.limited");
    }
    function notices(drink: Formula) {
        if (zh.value) return drink.simulation_notes;
        return [...new Set(drink.simulation_notes.map((note) => {
            if (note.startsWith("原配方没有指定调制方法")) return t("learn.noDilution");
            if (note.startsWith("原料或用量已改变")) return t("learn.stepsChanged");
            return t("practice." + (noticeKey(note) ?? "check"));
        }))];
    }
    function caution(step: Step, drink: Formula) {
        if (zh.value || !step.caution) return step.caution;
        const item = drink.ingredients?.find((row) => row.ingredient.id === step.ingredient_id);
        if (item?.note && step.caution === drink.zh?.ingredient_notes?.[item.ingredient.catalog_id ?? ""]) return ingredientNote(item.note);
        const key = noticeKey(step.caution);
        return key ? t("practice." + key) : t("practice.check");
    }
    return { reason, notices, caution };
}
