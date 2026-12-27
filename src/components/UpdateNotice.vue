<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { useEventListener, useIntervalFn, useThrottleFn } from "@vueuse/core";
import { useRegisterSW } from "virtual:pwa-register/vue";

const { t } = useI18n();
const loadError = ref(false);
let worker: ServiceWorkerRegistration | undefined;
// A different tab can activate the new worker. Only reload the tab that opted in.
let accepted = false;
const { needRefresh, updateServiceWorker } = useRegisterSW({
    onNeedReload() {
        if (!accepted) {
            needRefresh.value = true;
            return;
        }
        accepted = false;
        window.location.reload();
    },
    onRegisteredSW(_url, registration) {
        worker = registration;
    },
});
const check = useThrottleFn(async () => {
    if (!worker || !navigator.onLine || document.hidden) return;
    // The local server may be restarting. Its next check can pick up the update.
    await worker.update().catch(() => undefined);
}, 60000);
useIntervalFn(check, 30 * 60 * 1000);
useEventListener(window, "online", check);
useEventListener(window, "focus", check);
useEventListener(document, "visibilitychange", check);
useEventListener(window, "vite:preloadError", (event: Event) => {
    event.preventDefault();
    loadError.value = true;
    void check();
});

function refresh() {
    if (!worker?.waiting) return window.location.reload();
    accepted = true;
    void updateServiceWorker();
}
</script>
<template>
    <aside v-if="loadError || needRefresh" class="update-notice expand sheet" role="status">
        <strong>{{ t(loadError ? "ui.loadFailure" : "ui.updateAvailable") }}</strong>
        <p>{{ t("ui.keepWork") }}</p>
        <div class="row">
            <button type="button" class="cta" @click="refresh">{{ t("ui.refresh") }}</button>
            <button
                type="button"
                class="text-btn"
                @click="
                    needRefresh = false;
                    loadError = false;
                "
            >
                {{ t("ui.later") }}
            </button>
        </div>
    </aside>
</template>
<style scoped>
.update-notice {
    position: fixed;
    z-index: 1500;
    bottom: max(0.8rem, env(safe-area-inset-bottom));
    right: 1rem;
    width: min(26rem, calc(100% - 2rem));
    box-shadow: 0 0.5rem 2rem #11080442;
}
.update-notice p {
    margin: 0.35rem 0 0.75rem;
}
</style>
