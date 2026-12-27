import { createApp, watch, unref } from "vue";
// @ts-ignore
import App from "./App.vue";
import { createI18n } from "vue-i18n";
import ToastPlugin from "vue-toast-notification";
import { registerSW } from "virtual:pwa-register";
import router from "./router";
import dialog from "./components/Dialog/plugin";
import "./assets/main.css";
import "./assets/expand.css";
import { useTheme } from "./composables/useTheme";
import AppState from "./AppState";
import { messages } from "./locales/messages";
import { loadLanguage } from "./locales/content";

import en_US from "./locales/en-US";
import hr_HR from "./locales/hr-HR";
import fr_FR from "./locales/fr-FR";
import de_DE from "./locales/de-DE";
import pl_PL from "./locales/pl-PL";
import it_IT from "./locales/it-IT";
import sv_SE from "./locales/sv-SE";
import zh_CN from "./locales/zh-CN";
import nl_NL from "./locales/nl-NL";
import cs_CZ from "./locales/cs-CZ";
import fi_FI from "./locales/fi-FI";

const UPDATE_CHECK_INTERVAL = 30 * 60 * 1000;
const UPDATE_CHECK_THROTTLE = 60 * 1000;

let isUpdatePending = false;

document.addEventListener("visibilitychange", () => {
    if (isUpdatePending && document.visibilityState === "hidden") {
        window.location.reload();
    }
});

registerSW({
    immediate: true,
    onNeedReload() {
        if (document.visibilityState === "hidden") {
            window.location.reload();
            return;
        }

        // Don't reload while the user is working, apply the update once the app is backgrounded
        isUpdatePending = true;
    },
    onRegisteredSW(_swScriptUrl, registration) {
        if (!registration) {
            return;
        }

        let lastUpdateCheck = 0;

        const checkForUpdate = () => {
            if (!navigator.onLine) {
                return;
            }

            if (Date.now() - lastUpdateCheck < UPDATE_CHECK_THROTTLE) {
                return;
            }

            lastUpdateCheck = Date.now();

            registration.update().catch(() => {
                // Update checks are best effort, the next one will retry
            });
        };

        setInterval(checkForUpdate, UPDATE_CHECK_INTERVAL);

        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible") {
                checkForUpdate();
            }
        });

        window.addEventListener("online", checkForUpdate);
        window.addEventListener("focus", checkForUpdate);
    },
});

if (window.srConfig.ANALYTICS_DOMAIN) {
    const { init } = await import("@plausible-analytics/tracker");
    init({
        domain: window.srConfig.ANALYTICS_DOMAIN,
        outboundLinks: true,
    });
}

const appState = new AppState();

let userSelectedLocale = appState.language;
if (!userSelectedLocale) {
    userSelectedLocale = window.srConfig.DEFAULT_LOCALE || "en-US";
}

await loadLanguage(userSelectedLocale);
useTheme(appState.theme);

const app = createApp(App);

if (window.srConfig.SENTRY_DSN) {
    const { init } = await import("@sentry/vue");
    init({
        app,
        release: window.srConfig.VERSION,
        dsn: window.srConfig.SENTRY_DSN,
        integrations: [],
    });
}

// @ts-ignore
const i18n = createI18n({
    legacy: false,
    locale: userSelectedLocale,
    fallbackLocale: "en-US",
    numberFormats: {
        "en-US": en_US.numbers,
        "hr-HR": hr_HR.numbers,
        "fr-FR": fr_FR.numbers,
        "de-DE": de_DE.numbers,
        "pl-PL": pl_PL.numbers,
        "it-IT": it_IT.numbers,
        "sv-SE": sv_SE.numbers,
        "zh-CN": zh_CN.numbers,
        "nl-NL": nl_NL.numbers,
        "cs-CZ": cs_CZ.numbers,
        "fi-FI": fi_FI.numbers,
    },
    datetimeFormats: {
        "en-US": en_US.datetime,
        "hr-HR": hr_HR.datetime,
        "fr-FR": fr_FR.datetime,
        "de-DE": de_DE.datetime,
        "pl-PL": pl_PL.datetime,
        "it-IT": it_IT.datetime,
        "sv-SE": sv_SE.datetime,
        "zh-CN": zh_CN.datetime,
        "nl-NL": nl_NL.datetime,
        "cs-CZ": cs_CZ.datetime,
        "fi-FI": fi_FI.datetime,
    },
    messages,
});

watch(()=>unref(i18n.global.locale), language=>{ document.documentElement.lang=language; },{immediate:true});

app.use(router);
app.use(dialog);
app.use(i18n);
app.use(ToastPlugin, {
    position: "top",
    type: "default",
    duration: 1500,
    pauseOnHover: true,
});

app.mount("#app");

console.info(`
                    ██▒▒██▒▒██
                      ██▒▒██▒▒
    ▒▒▒▒▒▒              ██▒▒██
  ▒▒      ▒▒          ▒▒  ██▒▒
  ▒▒  ██  ▒▒████████▒▒██    ██
  ▒▒  ██          ▒▒  ██
    ▒▒██░░░░░░░░▒▒░░░░██
        ██░░░░░░░░░░██
          ██░░░░░░██
            ██████
              ██
              ██
              ██
              ██
              ██
          ████░░████            `);
