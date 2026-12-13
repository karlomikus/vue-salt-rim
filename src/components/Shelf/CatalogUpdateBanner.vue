<template>
    <div v-if="updateAvailable" class="catalog-update">
        <span>{{ $t("catalog-update.available", { version: latestVersion }) }}</span>
        <button class="catalog-update__action" :disabled="isSyncing" @click="syncNow">
            {{ isSyncing ? $t("catalog-update.syncing") : $t("catalog-update.sync-now") }}
        </button>
        <button class="catalog-update__dismiss" :aria-label="$t('close')" @click="dismiss">
            &times;
        </button>
    </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import AppState from "@/AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import { useConfirm } from "@/composables/confirm";
import { useSaltRimToast } from "@/composables/toast";

const { t } = useI18n();
const appState = new AppState();
const confirm = useConfirm();
const toast = useSaltRimToast();

const latestVersion = ref<string | null>(null);
const dismissed = ref(false);
const isSyncing = ref(false);

const dismissStorageKey = computed(() => `catalog-update-dismissed-${appState.bar.id}`);

function getDismissedVersion(): string | null {
    try {
        return sessionStorage.getItem(dismissStorageKey.value);
    } catch {
        return null;
    }
}

const updateAvailable = computed(() => {
    if (dismissed.value || !appState.bar.access?.can_edit) {
        return false;
    }

    // Bars that were never synced from the datapack (e.g. created manually) are not prompted
    return latestVersion.value !== null && appState.bar.catalog_version !== null && appState.bar.catalog_version !== latestVersion.value;
});

function dismiss() {
    dismissed.value = true;
    try {
        sessionStorage.setItem(dismissStorageKey.value, latestVersion.value ?? "");
    } catch {
        // Non-critical, banner is already hidden for this session
    }
}

async function checkCatalogVersion() {
    try {
        const serverVersion = await BarAssistantClient.getServerVersion();
        latestVersion.value = serverVersion?.data?.latest_catalog_version ?? null;
        // Dismissal only suppresses the current version; a new version shows the banner again
        dismissed.value = latestVersion.value !== null && getDismissedVersion() === latestVersion.value;
    } catch {
        // Non-critical check, fail silently
    }
}

function syncNow() {
    confirm.show(t("bars.confirm-datapack-sync"), {
        onResolved: async (dialog: any) => {
            isSyncing.value = true;
            toast.default(t("bars.datapack-sync-started", { name: appState.bar.name }));
            dialog.close();
            try {
                await BarAssistantClient.datapackSync(appState.bar.id);
                dismissed.value = true;
                appState.bar.catalog_version = latestVersion.value;
                appState.setBar(appState.bar);
            } catch (e: any) {
                toast.error(e.message);
            } finally {
                isSyncing.value = false;
            }
        },
    });
}

checkCatalogVersion();
</script>

<style scoped>
.catalog-update {
    --bg-svg: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='rgba(173,199,139,1)'%3E%3Cpath d='M12 4C9.4095 4 7.10606 5.23053 5.64274 7.14274L8 9.5H2V3.5L4.21863 5.71863C6.05061 3.452 8.85558 2 12 2 17.5228 2 22 6.47715 22 12H20C20 7.58172 16.4183 4 12 4ZM4 12C4 16.4183 7.58172 20 12 20 14.5905 20 16.894 18.7695 18.3573 16.8573L16 14.5 22 14.5V20.5L19.7814 18.2814C17.9494 20.548 15.1444 22 12 22 6.47715 22 2 17.5228 2 12H4Z'%3E%3C/path%3E%3C/svg%3E");

    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--gap-size-2);
    padding: 5rem 1rem 1rem 1rem;
    border-radius: var(--radius-2);
    box-shadow: var(--shadow-elevation-medium);
    background-color: #e6f2d9;
    background-image: var(--bg-svg);
    background-repeat: no-repeat;
    background-position: left 1rem top 1rem;
    background-size: 64px 64px;
    color: #3d5221;
    margin-bottom: var(--gap-size-2);
    border-top: 1px solid #f3f9ec;
}

.dark-theme .catalog-update {
    background-color: #2c3a1e;
    color: #b9d69a;
}

.catalog-update__action {
    margin-left: auto;
    padding: 4px 10px;
    border: none;
    border-radius: 2px;
    cursor: pointer;
    background-color: #3d5221;
    color: #fff;
}

.catalog-update__action:disabled {
    opacity: 0.6;
    cursor: default;
}

.catalog-update__dismiss {
    padding: 0 4px;
    border: none;
    background: none;
    cursor: pointer;
    font-size: 1.1rem;
    line-height: 1;
    color: inherit;
    opacity: 0.7;

    &:hover {
        opacity: 1;
    }
}
</style>
