<template>
    <div class="site-header-wrapper">
        <header class="site-header">
            <div class="header-bar">
                <div class="header-bar__left">
                    <SiteLogo :bar="appState.bar"></SiteLogo>
                </div>
                <nav class="header-bar__navigation">
                    <template v-if="appState.bar.id">
                        <SaltRimDialog v-model="showSearchDialog" class="site-autocomplete-dialog">
                            <template #trigger>
                                <button type="button" class="header-bar__navigation__link" :aria-label="t('search.title')" @click="showSearchDialog = !showSearchDialog">
                                    <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
                                        <path fill="none" d="M0 0h24v24H0z" />
                                        <path
                                            d="M18.031 16.617l4.283 4.282-1.415 1.415-4.282-4.283A8.96 8.96 0 0 1 11 20c-4.968 0-9-4.032-9-9s4.032-9 9-9 9 4.032 9 9a8.96 8.96 0 0 1-1.969 5.617zm-2.006-.742A6.977 6.977 0 0 0 18 11c0-3.868-3.133-7-7-7-3.868 0-7 3.132-7 7 0 3.867 3.132 7 7 7a6.977 6.977 0 0 0 4.875-1.975l.15-.15z"
                                        />
                                    </svg>
                                </button>
                            </template>
                            <template #dialog>
                                <SiteAutocompleteBasic v-if="shouldUseBasicSearch" @close-autocomplete="showSearchDialog = false"></SiteAutocompleteBasic>
                                <SiteAutocomplete v-else @close-autocomplete="showSearchDialog = false"></SiteAutocomplete>
                            </template>
                        </SaltRimDialog>
                    </template>
                    <SaltRimDropdown>
                        <template #default="{ toggleDropdown }">
                            <button type="button" class="header-bar__navigation__link" :aria-label="t('profile')" @click="toggleDropdown">
                                <svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
                                    <path
                                        d="M20 22H18V20C18 18.3431 16.6569 17 15 17H9C7.34315 17 6 18.3431 6 20V22H4V20C4 17.2386 6.23858 15 9 15H15C17.7614 15 20 17.2386 20 20V22ZM12 13C8.68629 13 6 10.3137 6 7C6 3.68629 8.68629 1 12 1C15.3137 1 18 3.68629 18 7C18 10.3137 15.3137 13 12 13ZM12 11C14.2091 11 16 9.20914 16 7C16 4.79086 14.2091 3 12 3C9.79086 3 8 4.79086 8 7C8 9.20914 9.79086 11 12 11Z"
                                    ></path>
                                </svg>
                            </button>
                        </template>
                        <template #content>
                            <RouterLink class="dropdown-menu__item" :to="{ name: 'settings.profile' }">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18">
                                    <path
                                        d="M20 22H18V20C18 18.3431 16.6569 17 15 17H9C7.34315 17 6 18.3431 6 20V22H4V20C4 17.2386 6.23858 15 9 15H15C17.7614 15 20 17.2386 20 20V22ZM12 13C8.68629 13 6 10.3137 6 7C6 3.68629 8.68629 1 12 1C15.3137 1 18 3.68629 18 7C18 10.3137 15.3137 13 12 13ZM12 11C14.2091 11 16 9.20914 16 7C16 4.79086 14.2091 3 12 3C9.79086 3 8 4.79086 8 7C8 9.20914 9.79086 11 12 11Z"
                                    ></path>
                                </svg>
                                {{ appState.user.name }}
                            </RouterLink>
                            <RouterLink class="dropdown-menu__item" :to="{ name: 'bars' }">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18">
                                    <path
                                        d="M21 19H23V21H1V19H3V4C3 3.44772 3.44772 3 4 3H14C14.5523 3 15 3.44772 15 4V19H19V11H17V9H20C20.5523 9 21 9.44772 21 10V19ZM5 5V19H13V5H5ZM7 11H11V13H7V11ZM7 7H11V9H7V7Z"
                                    ></path>
                                </svg>
                                {{ t("bars.title") }}
                            </RouterLink>
                            <a class="dropdown-menu__item" href="#logout" @click.prevent="logout">
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18">
                                    <path
                                        d="M5 11H13V13H5V16L0 12L5 8V11ZM3.99927 18H6.70835C8.11862 19.2447 9.97111 20 12 20C16.4183 20 20 16.4183 20 12C20 7.58172 16.4183 4 12 4C9.97111 4 8.11862 4.75527 6.70835 6H3.99927C5.82368 3.57111 8.72836 2 12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22C8.72836 22 5.82368 20.4289 3.99927 18Z"
                                    ></path>
                                </svg>
                                {{ t("logout") }}
                            </a>
                        </template>
                    </SaltRimDropdown>
                </nav>
            </div>
        </header>
        <nav v-if="appState.bar.id" class="subnavigation-bar">
            <div class="subnavigation-bar__nav">
                <RouterLink :to="{ name: 'home' }" exact-active-class="current-nav">{{ t("bars.bar") }}</RouterLink>
                <RouterLink :to="{ name: 'cocktails' }" :class="{ 'current-nav': route.path.startsWith('/cocktails') }">{{ t("cocktail.cocktails") }}</RouterLink>
                <RouterLink :to="{ name: 'ingredients' }" :class="{ 'current-nav': route.path.startsWith('/ingredients') }">{{ t("ingredient.ingredients") }}</RouterLink>
                <RouterLink :to="{ name: 'shopping-list.index' }" :class="{ 'current-nav': route.path.startsWith('/shopping-list') }">{{ t("your-shopping-list") }}</RouterLink>
                <RouterLink :to="{ name: 'collections.cocktails' }" :class="{ 'current-nav': route.path.startsWith('/collections') }">{{ t("collections.title") }}</RouterLink>
                <RouterLink v-if="appState.isAdmin()" :to="{ name: 'menu' }" :class="{ 'current-nav': route.path.startsWith('/menu') }">{{ t("menu.title") }}</RouterLink>
                <RouterLink :to="{ name: 'calculators.index' }" :class="{ 'current-nav': route.path.startsWith('/calculators') }">{{ t("calculators.title") }}</RouterLink>
                <RouterLink :to="{ name: 'settings' }" :class="{ 'current-nav': route.path.startsWith('/settings') }">{{ t("settings") }}</RouterLink>
            </div>
        </nav>
    </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter, useRoute } from "vue-router";
import BarAssistantClient from "@/api/BarAssistantClient";
import AppState from "@/AppState";
import { dialogBus } from "@/composables/eventBus";
import { useTheme } from "@/composables/useTheme";
import { useBasicSearch } from "@/composables/useBasicSearch";
import SaltRimDialog from "@/components/Dialog/SaltRimDialog.vue";
import SiteLogo from "@/components/Layout/SiteLogo.vue";
import SaltRimDropdown from "@/components/SaltRimDropdown.vue";
import SiteAutocomplete from "@/components/SiteAutocomplete.vue";
import SiteAutocompleteBasic from "@/components/SiteAutocompleteBasic.vue";

const { t } = useI18n();
const router = useRouter();
const route = useRoute();

const appState = new AppState();
const showSearchDialog = ref(false);
const shouldUseBasicSearch = useBasicSearch();

function logout() {
    dialogBus.emit("requestConfirm", {
        body: t("auth.confirm-logout"),
        onResolved: (dialog: { close: () => void }) => {
            dialog.close();
            BarAssistantClient.logout().then(() => {
                useTheme("light");
                const appState = new AppState();
                appState.clear();
                router.push({ name: "login" });
            });
        },
    });
}

function onKeydown(evt: KeyboardEvent) {
    if (evt.ctrlKey && evt.key === "k") {
        evt.preventDefault();
        showSearchDialog.value = !showSearchDialog.value;
    }
}

onMounted(() => {
    if (appState.theme) {
        useTheme(appState.theme);
    }
    document.addEventListener("keydown", onKeydown);
});

onUnmounted(() => {
    document.removeEventListener("keydown", onKeydown);
});
</script>

<style scoped>
.site-header-wrapper {
    margin-bottom: 1rem;
}

.site-header {
    background-color: var(--color-site-header);
}

.header-bar {
    padding: 1rem 0.5rem;
    display: flex;
    max-width: var(--site-width);
    margin: 0 auto;
}

.header-bar__left {
    display: flex;
}

.header-bar__navigation {
    margin-left: auto;
    display: flex;
    flex-shrink: 0;
    align-items: center;
}

.header-bar__navigation__link {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    color: rgba(255, 255, 255, 0.7);
    background: none;
    border: 0;
    padding: 0;
    cursor: pointer;
}

:deep(.header-bar__navigation__link svg) {
    fill: currentColor;
    width: 20px;
    height: 20px;
}

.header-bar__navigation__link:focus-visible,
.header-bar__navigation__link:active {
    color: #fff;
    background-color: rgba(255, 255, 255, 0.1);
}

@media (hover: hover) and (pointer: fine) {
    .header-bar__navigation__link:hover {
        color: #fff;
        background-color: rgba(255, 255, 255, 0.1);
    }
}

.header-bar__navigation__link.current-nav {
    border-radius: var(--radius-1);
    color: #fff;
    background-color: rgba(0, 0, 0, 0.3);
}

@media (max-width: 750px) {
    .site-header-wrapper {
        margin-bottom: 0.5rem;
    }

    .header-bar {
        padding: 0.5rem;
        justify-content: space-between;
    }

    .subnavigation-bar {
        display: none;
    }
}

.subnavigation-bar {
    background-color: var(--color-site-header-subnavigation);
}

.subnavigation-bar__nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    max-width: var(--site-width);
    margin: 0 auto;
}

.subnavigation-bar__nav > a {
    display: block;
    padding: 0.5rem 1.25rem;
    font-size: 1rem;
    text-decoration: none;
    font-weight: var(--fw-bold);
    color: rgba(255, 255, 255, 0.7);
    white-space: nowrap;
    user-select: none;
    -webkit-user-select: none;
}

@media (hover: hover) and (pointer: fine) {
    .subnavigation-bar__nav > a:hover {
        color: #fff;
    }
}

.subnavigation-bar__nav > a.current-nav {
    color: #fff;
    background-color: rgba(0, 0, 0, 0.25);
}
</style>
