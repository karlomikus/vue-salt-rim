import type { components } from "./api/api";

type Bar = components["schemas"]["Bar"];
type Profile = components["schemas"]["Profile"];

class AppState {
    theme: string;
    defaultUnit: "ml" | "oz" | "cl";
    defaultShelf: string;
    standardDrinkRegion: "us" | "uk";
    language: string | null;
    token: string | null;
    bar: Bar;
    user: Profile;
    rememberMe: boolean;
    isPasswordLoginEnabled: boolean;
    isAiEnabled: boolean;
    isAiImageEnabled: boolean;
    isAiClassificationEnabled: boolean;
    _key: string;

    constructor() {
        this.theme = "light";
        this.defaultUnit = "ml";
        this.defaultShelf = "bar";
        this.standardDrinkRegion = "uk";
        this.language = null;
        this.token = null;
        this.rememberMe = false;
        this.isPasswordLoginEnabled = true;
        this.isAiEnabled = false;
        this.isAiImageEnabled = false;
        this.isAiClassificationEnabled = false;
        this.bar = {} as Bar;
        this.user = {} as Profile;

        this._key = "_salt_rim";
        this._readStateFromStorage();
    }

    setToken(token: string | null) {
        this.token = token;
        this._updateState();
    }

    setUser(user: Profile) {
        this.user = user;
        this._updateState();
    }

    setBar(bar: Bar) {
        let searchHost = window.srConfig.MEILISEARCH_URL || bar.search_host || "";

        if (searchHost) {
            if (!(searchHost.startsWith("http://") || searchHost.startsWith("https://"))) {
                if (!searchHost.startsWith("/")) {
                    searchHost = "/" + searchHost;
                }

                searchHost = window.location.origin + searchHost;
            }
        }

        bar.search_host = searchHost;

        this.bar = bar;
        if (bar.settings && bar.settings.default_units) {
            this.setDefaultUnits(bar.settings.default_units);
        }
        this.standardDrinkRegion = bar.settings?.standard_drink_region ?? "uk";
        this._updateState();
    }

    forgetUser() {
        this.user = {} as Profile;
        this.token = null;
        this._updateState();
    }

    forgetBar() {
        this.bar = {} as Bar;
        this.standardDrinkRegion = "uk";
        this._updateState();
    }

    setDefaultUnits(unit: string) {
        if (unit == "ml" || unit == "oz" || unit == "cl") {
            this.defaultUnit = unit;
            this._updateState();
        }
    }

    setDefaultShelf(shelf: string) {
        this.defaultShelf = shelf;
        this._updateState();
    }

    setTheme(theme: string) {
        this.theme = theme;
        this._updateState();
    }

    setLanguage(language: string) {
        this.language = language;
        this._updateState();
    }

    setServerSettings(isPasswordLoginEnabled: boolean, isAiEnabled: boolean, isAiImageEnabled: boolean, isAiClassificationEnabled: boolean) {
        this.isPasswordLoginEnabled = isPasswordLoginEnabled;
        this.isAiEnabled = isAiEnabled;
        this.isAiImageEnabled = isAiImageEnabled;
        this.isAiClassificationEnabled = isAiClassificationEnabled;
        this._updateState();
    }

    hasUserInfo() {
        if (!this.user) {
            return false;
        }

        return this.user.id != null || this.user.id != undefined;
    }

    clear() {
        this._getStorage().removeItem(this._key);
    }

    get academyEnabled(): boolean {
        return !!this.bar.settings?.academy_enabled;
    }

    isAdmin() {
        return this.bar && this.bar.id && this.bar.access.role_id == 1;
    }

    isGeneral() {
        return this.bar && this.bar.id && this.bar.access.role_id == 3;
    }

    isGuest() {
        return this.bar && this.bar.id && this.bar.access.role_id == 4;
    }

    isSubscribed() {
        if (!this.user) {
            return false;
        }

        if (window.srConfig.BILLING_ENABLED === true) {
            return this.user.is_subscribed;
        }

        return true;
    }

    isBillingEnabled() {
        return window.srConfig.BILLING_ENABLED === true;
    }

    _getStorage(): Storage {
        const val = localStorage.getItem("sr_remember_login");
        const rememberMe = val === null || val === "true" ? true : false;

        if (rememberMe === false) {
            return sessionStorage;
        }

        return localStorage;
    }

    _updateState() {
        this._getStorage().setItem(this._key, JSON.stringify(this));
    }

    _readStateFromStorage() {
        if (this._getStorage().getItem(this._key)) {
            const newState = JSON.parse(this._getStorage().getItem(this._key) ?? "");

            this.theme = newState.theme;
            this.defaultUnit = newState.defaultUnit;
            this.defaultShelf = newState.defaultShelf;
            this.standardDrinkRegion = newState.standardDrinkRegion ?? "uk";
            this.language = newState.language;
            this.token = newState.token;
            this.rememberMe = newState.rememberMe;
            this.bar = newState.bar;
            this.user = newState.user;
            this.isPasswordLoginEnabled = newState.isPasswordLoginEnabled;
            this.isAiEnabled = newState.isAiEnabled;
            this.isAiImageEnabled = newState.isAiImageEnabled;
            this.isAiClassificationEnabled = newState.isAiClassificationEnabled;
        }
    }
}

export default AppState;
