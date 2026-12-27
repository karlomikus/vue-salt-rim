<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { ref } from "vue";
import { loadLanguage } from "@/locales/content";
import AppState from "@/AppState";
import SiteLogo from "@/components/Layout/SiteLogo.vue";
const { t, locale, availableLocales } = useI18n();
const changing = ref(false);
async function changeLocale(event: Event) {
    const language = (event.target as HTMLSelectElement).value;
    changing.value = true;
    try {
        await loadLanguage(language);
        locale.value = language;
        new AppState().setLanguage(language);
    } finally {
        changing.value = false;
    }
}
</script>
<template>
    <header class="auth-brand">
        <SiteLogo element="div" />
        <select :aria-label="t('ui-language')" :value="locale" :disabled="changing" @change="changeLocale">
            <option v-for="code in availableLocales" :key="code" :value="code">{{ t("locales." + code) }}</option>
        </select>
    </header>
</template>
<style scoped>
.auth-brand {
    display: flex;
    width: min(400px, 100%);
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
}
select {
    border: none;
    color: white;
    background: transparent;
    padding: 0.4rem 0;
    font-size: 0.9rem;
    cursor: pointer;
}
option {
    color: CanvasText;
    background: Canvas;
}
</style>
