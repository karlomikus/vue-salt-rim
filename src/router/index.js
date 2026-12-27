import { createRouter, createWebHistory, START_LOCATION } from "vue-router";
import qs from "qs";
import AppState from "../AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import { barBus } from "@/composables/eventBus";
import { useSaltRimToast } from "@/composables/toast";
import { activeMessages } from "@/locales/messages";

const router = createRouter({
    history: createWebHistory(),
    scrollBehavior(to, from, savedPosition) {
        if (to.name === "academy" && to.params.unit === "technique" && to.path === from.path) return false;
        if (savedPosition) {
            return new Promise((resolve) => {
                setTimeout(() => {
                    resolve(savedPosition);
                }, 300);
            });
        } else {
            return { top: 0 };
        }
    },
    parseQuery(query) {
        return qs.parse(query);
    },
    stringifyQuery(query) {
        const result = qs.stringify(query);

        return result ? `${result}` : "";
    },
    routes: [
        {
            path: "/login",
            name: "login",
            component: () => import("../views/LoginView.vue"),
            meta: { requiresAuth: false },
        },
        {
            path: "/oauth/callback",
            name: "oauth.callback",
            component: () => import("../views/OauthCallbackView.vue"),
            meta: { requiresAuth: false },
        },
        {
            path: "/service-down",
            name: "service-down",
            component: () => import("../views/ServiceDownView.vue"),
            meta: { requiresAuth: false },
        },
        {
            path: "/register",
            name: "register",
            component: () => import("../views/RegisterView.vue"),
            meta: { requiresAuth: false },
        },
        {
            path: "/forgot-password",
            name: "forgot-password",
            component: () => import("../views/ForgotPasswordView.vue"),
            meta: { requiresAuth: false },
        },
        {
            path: "/reset-password",
            name: "reset-password",
            component: () => import("../views/ResetPasswordView.vue"),
            meta: { requiresAuth: false },
        },
        {
            path: "/confirmation/:id/:hash",
            name: "confirmation",
            component: () => import("../views/ConfirmationView.vue"),
            meta: { requiresAuth: false },
        },
        {
            path: "/e",
            component: () => import("../PublicLayout.vue"),
            meta: { requiresAuth: false },
            children: [
                {
                    path: "cocktail/:ulid/:slug",
                    name: "e.cocktail",
                    component: () => import("../components/Public/PublicCocktailView.vue"),
                },
            ],
        },
        // This new route allows bars with custom links such as 'form' or 'join' (which are already reserved routes) to be seen by the user.
        // This is the new default route that is displayed with a public menu, but the user can still access the legacy route as to not break the QR codes.
        {
            path: "/menu/:slug",
            name: "menu.menu",
            redirect: (to) => {
                return { name: "public.menu.show", params: { barId: to.params.slug } };
            },
            meta: { requiresAuth: false },
        },
        {
            path: "/bars/:slug",
            name: "bars.menu",
            component: () => import("../views/MenuPublicView.vue"),
            meta: { requiresAuth: false },
        },
        {
            path: "/",
            component: () => import("../AuthLayout.vue"),
            children: [
                {
                    path: "/",
                    name: "home",
                    component: () => import("../views/HomeView.vue"),
                    meta: { requiresBar: true },
                },
                {
                    path: "/academy",
                    component: () => import("../academy/AcademyLayout.vue"),
                    meta: { requiresBar: true, requiresAcademy: true },
                    children: [
                        { path: "studio", name: "studio", component: () => import("../views/StudioView.vue") },
                        { path: "lab", name: "lab", component: () => import("../views/LabView.vue") },
                        { path: "gear/:id?", name: "gear", component: () => import("../views/GearView.vue") },
                        { path: ":unit?/:topic?", name: "academy", component: () => import("../views/AcademyView.vue") },
                    ],
                },
                {
                    path: "/cocktails",
                    name: "cocktails",
                    component: () => import("../views/CocktailsView.vue"),
                    meta: { requiresBar: true },
                },
                {
                    path: "/cocktails/form",
                    name: "cocktails.form",
                    component: () => import("../views/CocktailsFormView.vue"),
                    meta: { requiresBar: true, requiresEditor: true },
                },
                {
                    path: "/cocktails/scrape",
                    name: "cocktails.scrape",
                    component: () => import("../views/CocktailsScrapeView.vue"),
                    meta: { requiresBar: true, requiresEditor: true },
                },
                {
                    path: "/cocktails/:id",
                    name: "cocktails.show",
                    component: () => import("../views/CocktailView.vue"),
                    meta: { requiresBar: true },
                },
                {
                    path: "/ingredients/:id",
                    name: "ingredients.show",
                    component: () => import("../views/IngredientView.vue"),
                    meta: { requiresBar: true },
                },
                {
                    path: "/ingredients/form",
                    name: "ingredients.form",
                    component: () => import("../views/IngredientFormView.vue"),
                    meta: { requiresBar: true, requiresEditor: true },
                },
                {
                    path: "/ingredients/import",
                    name: "ingredients.import",
                    component: () => import("../views/IngredientImport.vue"),
                    meta: { requiresBar: true, requiresEditor: true },
                },
                {
                    path: "/ingredients",
                    name: "ingredients",
                    component: () => import("../views/IngredientsView.vue"),
                    meta: { requiresBar: true },
                },
                {
                    path: "/settings",
                    name: "settings",
                    redirect: { name: "settings.profile" },
                },
                {
                    path: "/settings/profile",
                    name: "settings.profile",
                    component: () => import("../views/SettingsProfileView.vue"),
                },
                {
                    path: "/settings/billing",
                    name: "settings.billing",
                    beforeEnter: () => new AppState().isBillingEnabled() || {name:"settings.profile"},
                    component: () => import("../views/SettingsBillingView.vue"),
                },
                {
                    path: "/settings/glasses",
                    name: "settings.glasses",
                    component: () => import("../views/SettingsGlassesView.vue"),
                    meta: { requiresBar: true, requiresAdmin: true },
                },
                {
                    path: "/settings/users",
                    name: "settings.users",
                    component: () => import("../views/SettingsUsersView.vue"),
                    meta: { requiresBar: true, requiresAdmin: true },
                },
                {
                    path: "/settings/tags",
                    name: "settings.tags",
                    component: () => import("../views/SettingsTagsView.vue"),
                    meta: { requiresBar: true, requiresAdmin: true },
                },
                {
                    path: "/settings/cocktail-methods",
                    name: "settings.cocktail-methods",
                    component: () => import("../views/SettingsCocktailMethodsView.vue"),
                    meta: { requiresBar: true, requiresAdmin: true },
                },
                {
                    path: "/collections/cocktail",
                    name: "collections.cocktails",
                    component: () => import("../views/CocktailCollections.vue"),
                    meta: { requiresBar: true },
                },
                {
                    path: "/collections/:id/quantity-calculator",
                    name: "collections.quantity-calculator",
                    component: () => import("../views/QuantityCalcView.vue"),
                    meta: { requiresBar: true },
                },
                {
                    path: "/settings/utensils",
                    name: "settings.utensils",
                    component: () => import("../views/SettingsUtensilsView.vue"),
                    meta: { requiresBar: true, requiresAdmin: true },
                },
                {
                    path: "/settings/price-categories",
                    name: "settings.price-categories",
                    component: () => import("../views/SettingsPriceCategoriesView.vue"),
                    meta: { requiresBar: true, requiresAdmin: true },
                },
                {
                    path: "/settings/tokens",
                    name: "settings.tokens",
                    component: () => import("../views/SettingsAPIView.vue"),
                },
                {
                    path: "/settings/exports",
                    name: "settings.exports",
                    component: () => import("../views/SettingsExportsView.vue"),
                },
                {
                    path: "/settings/about",
                    name: "settings.about",
                    component: () => import("../views/SettingsAboutView.vue"),
                },
                {
                    path: "/bars",
                    name: "bars",
                    component: () => import("../views/BarsView.vue"),
                },
                {
                    path: "/bars/form",
                    name: "bars.form",
                    component: () => import("../views/BarFormView.vue"),
                },
                {
                    path: "/bars/join/:invite?",
                    name: "bars.join",
                    component: () => import("../views/BarsView.vue"),
                },
                {
                    path: "/menu",
                    name: "menu",
                    component: () => import("../views/MenuView.vue"),
                    meta: { requiresBar: true, requiresAdmin: true },
                },
                {
                    path: "/shopping-list",
                    name: "shopping-list.index",
                    component: () => import("../views/ShoppingListView.vue"),
                    meta: { requiresBar: true },
                },
                {
                    path: "/calculators",
                    name: "calculators.index",
                    component: () => import("../views/CalculatorsIndex.vue"),
                    meta: { requiresBar: true },
                },
                {
                    path: "/calculators/form",
                    name: "calculators.form",
                    component: () => import("../views/CalculatorFormView.vue"),
                    meta: { requiresBar: true, requiresAdmin: true },
                },
            ],
        },
        {
            path: "/print",
            component: () => import("../PrintLayout.vue"),
            children: [
                {
                    path: "cocktail/:id",
                    name: "print.cocktail",
                    component: () => import("../views/CocktailPrintView.vue"),
                },
                {
                    path: "shopping-list",
                    name: "print.shopping-list",
                    component: () => import("../views/ShelfShoppingListPrintView.vue"),
                    meta: { requiresBar: true },
                },
            ],
        },
        {
            path: "/public/:barId",
            component: () => import("../PublicLayout.vue"),
            meta: { requiresAuth: false },
            children: [
                {
                    path: "cocktails",
                    name: "public.cocktails.index",
                    component: () => import("../components/Public/PublicCocktailsIndex.vue"),
                },
                {
                    path: "cocktails/:slug",
                    name: "public.cocktails.show",
                    component: () => import("../components/Public/PublicCocktailView.vue"),
                },
                {
                    path: "menu",
                    name: "public.menu.show",
                    component: () => import("../components/Public/PublicMenuShow.vue"),
                },
            ],
        },
    ],
});

router.beforeEach(async (to, from) => {
    const requiresAuth = to.meta.requiresAuth ?? true;
    const requiresBar = to.meta.requiresBar ?? false;
    const appState = new AppState();
    const registrationAllowed = window.srConfig.ALLOW_REGISTRATION && window.srConfig.ALLOW_REGISTRATION === "false" ? false : true;

    if (!registrationAllowed && to.name == "register") {
        return {
            path: "/login",
        };
    }

    if (requiresAuth && !appState.hasUserInfo()) {
        return { path: "/login", query: { redirect: to.fullPath } };
    }

    // A bar admin can change access while another member has the app open.
    const checkBar = from === START_LOCATION || (to.meta.requiresAcademy && to.path !== from.path);
    if (checkBar && requiresAuth && appState.bar.id && !["bars", "bars.join", "bars.form"].includes(to.name)) {
        try {
            const membership = (await BarAssistantClient.getBar(appState.bar.id)).data;
            const academyChanged = membership.settings.academy_enabled !== appState.academyEnabled;
            appState.setBar(membership);
            if (academyChanged) barBus.emit("barUpdated", membership);
        } catch (error) {
            if (error.status === 403 || error.status === 404) {
                appState.forgetBar();
                barBus.emit("barUpdated", appState.bar);
            }
            useSaltRimToast().error(error.message);
            return { name: "bars" };
        }
    }

    if (requiresBar && !appState.bar.id) {
        return { name: "bars" };
    }

    if (to.meta.requiresAcademy && !appState.academyEnabled) {
        return { name: "home", replace: true };
    }

    if ((to.meta.requiresAdmin && !appState.isAdmin()) || (to.meta.requiresEditor && appState.isGuest())) {
        const copy = activeMessages().nativeUi;
        useSaltRimToast().error(to.meta.requiresAdmin ? copy.adminOnly : copy.editorOnly);
        return { name: "home" };
    }
});

export default router;
