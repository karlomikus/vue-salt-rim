<template>
    <div v-if="updateAvailable" class="catalog-update">
        <span>{{ $t("catalog-update.available", { version: latestVersion }) }}</span>
        <button class="catalog-update__action" :disabled="isSyncing" @click="syncNow">
            {{ isSyncing ? $t("catalog-update.syncing") : $t("catalog-update.sync-now") }}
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

const updateAvailable = computed(() => {
    if (dismissed.value || !appState.bar.access?.can_edit) {
        return false;
    }

    // Bars that were never synced from the datapack (e.g. created manually) are not prompted
    return latestVersion.value !== null && appState.bar.catalog_version !== null && appState.bar.catalog_version !== latestVersion.value;
});

async function checkCatalogVersion() {
    try {
        const serverVersion = await BarAssistantClient.getServerVersion();
        latestVersion.value = serverVersion?.data?.latest_catalog_version ?? null;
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
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--gap-size-2);
    padding: 5px 8px;
    border-radius: 2px;
    background-color: #e6f2d9;
    color: #3d5221;
    margin-bottom: var(--gap-size-2);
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
</style>
