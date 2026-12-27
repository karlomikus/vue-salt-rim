import { useI18n } from "vue-i18n";
import en from "@/locales/messages/en-US.json";

// Presets are copied into each bar and can then be edited. Only translate unchanged source text.
const presets = en.nativeUi.presets;
const names = new Set(Object.values(presets.title));
const fields = new Map<string, string>();
for (const [group, source] of Object.entries(presets)) {
    for (const [key, text] of Object.entries(source)) {
        fields.set(text, `nativeUi.presets.${group}.${key}`);
    }
}

export function useCalculatorLanguage() {
    const { t } = useI18n();
    return (name: string, text: string | null | undefined = name) => {
        const key = text && fields.get(text);
        return names.has(name) && key ? t(key) : (text ?? "");
    };
}
