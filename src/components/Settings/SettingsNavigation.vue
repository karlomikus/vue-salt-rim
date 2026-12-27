<template>
    <nav class="settings-nav">
        <RouterLink :to="{ name: 'settings.profile' }">{{ t("profile") }}</RouterLink>
        <RouterLink :to="{ name: 'settings.tokens' }">{{ t("api.tokens") }}</RouterLink>
        <RouterLink :to="{ name: 'settings.exports' }">{{ t("exports.title") }}</RouterLink>
        <RouterLink :to="{ name: 'settings.about' }">{{ t("about.title") }}</RouterLink>
        <template v-if="showBilling === true">
            <RouterLink :to="{ name: 'settings.billing' }">{{ t("billing.title") }}</RouterLink>
        </template>
        <template v-if="appState.bar.access?.can_edit">
            <h3 class="page-subtitle">{{ appState.bar.name }}</h3>
            <RouterLink :to="{ name: 'bars.form', query: { id: appState.bar.id } }">{{ t("bars.settings") }}</RouterLink>
        </template>
        <template v-if="appState.isAdmin()">
            <RouterLink :to="{ name: 'settings.users' }">{{ t("users.title") }}</RouterLink>
            <RouterLink :to="{ name: 'settings.glasses' }">{{ t("glass-type.types") }}</RouterLink>
            <RouterLink :to="{ name: 'settings.tags' }">{{ t("tag.tags") }}</RouterLink>
            <RouterLink :to="{ name: 'settings.utensils' }">{{ t("utensils.title") }}</RouterLink>
            <RouterLink :to="{ name: 'settings.price-categories' }">{{ t("prices.price-categories") }}</RouterLink>
            <RouterLink :to="{ name: 'settings.cocktail-methods' }">{{ t("cocktail-methods.cocktail-methods") }}</RouterLink>
        </template>
    </nav>
</template>
<script setup lang="ts">
import { useI18n } from "vue-i18n";
import AppState from "@/AppState";

const { t } = useI18n();
const appState = new AppState();
const showBilling: boolean = window.srConfig.BILLING_ENABLED;
</script>
<style scoped>
.settings-nav {
    --sn-clr-bg-hover: var(--clr-gray-800);
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-2);
}

.dark-theme .settings-nav {
    --sn-clr-bg-hover: var(--clr-gray-800);
}

.settings-nav a {
    padding: 5px 10px;
    text-decoration: none;
    border-radius: var(--radius-2);
}

.settings-nav a.router-link-exact-active {
    background-color: var(--sn-clr-bg-hover);
    color: #fff;
}
@media (max-width: 750px) {
    .settings-nav {
        flex-flow: row wrap;
        gap: var(--gap-size-1);
    }

    .settings-nav .page-subtitle {
        flex-basis: 100%;
        margin: 0.5rem 0 0;
    }

    .settings-nav a {
        display: inline-flex;
        align-items: center;
        min-height: 40px;
    }
}
</style>
