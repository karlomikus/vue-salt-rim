<template>
    <OverlayLoader v-if="isLoading" />
    <form v-if="!editId || bar.id" @submit.prevent="submit">
        <PageHeader>
            {{ $t("bars.bar") }}
        </PageHeader>
        <h3 class="form-section-title">{{ $t("bars.information") }}</h3>
        <div class="block-container block-container--padded">
            <div class="form-group">
                <label class="form-label form-label--required" for="name">{{ $t("name") }}:</label>
                <input
                    id="name"
                    v-model="bar.name"
                    class="form-input"
                    type="text"
                    required
                />
            </div>
            <div class="form-group">
                <label class="form-label" for="subtitle">{{ $t("subtitle") }}:</label>
                <input id="subtitle" v-model="bar.subtitle" class="form-input" type="text" />
            </div>
            <div class="form-group">
                <label class="form-label" for="bar-default-data">{{ $t("bars.default-data") }}:</label>
                <template v-if="!bar.id">
                    <select id="bar-default-data" v-model="selectedOptions" class="form-select" required>
                        <option v-for="option in importOptions" :key="option.value" :value="option.value">{{ option.name }}</option>
                        <option :value="undefined">{{ $t("bars.no-default.data") }}</option>
                    </select>
                </template>
                <div v-else>
                    <button type="button" class="button button--outline" @click="runBarDatapackSync"><OverlayLoader v-if="isDataSyncRunning" />{{ $t("bars.sync-data") }}</button>
                </div>
            </div>
            <div class="form-group">
                <SaltRimCheckbox
                    id="toggle-academy"
                    v-model="bar.settings.academy_enabled"
                    :label="$t('bars.enable-academy')"
                    :description="$t('bars.academy-description')"
                />
            </div>
            <div class="sr-grid sr-grid--2-col">
                <div class="form-group">
                    <label class="form-label" for="bar-units">{{ $t("default-units") }}:</label>
                    <select id="bar-units" v-model="bar.settings.default_units" class="form-select" required>
                        <option :value="undefined">{{ $t("no-default-units") }}</option>
                        <option v-for="unit in availableUnits" :key="unit.value" :value="unit.value">{{ unit.text }}</option>
                    </select>
                    <p class="form-input-hint">{{ $t("bar.default-units-hint") }}</p>
                </div>
                <div class="form-group">
                    <label class="form-label" for="default-currency">{{ $t("default-currency") }}:</label>
                    <input id="default-currency" v-model="bar.settings.default_currency" class="form-input" type="text" />
                    <p class="form-input-hint">{{ $t("bar.default-currency-hint") }}</p>
                </div>
                <div class="form-group">
                    <label class="form-label" for="standard-drink-region">{{ $t("bar.standard-drink-region") }}:</label>
                    <select id="standard-drink-region" v-model="bar.settings.standard_drink_region" class="form-select">
                        <option value="uk">{{ $t("bar.standard-drink-region-uk") }}</option>
                        <option value="us">{{ $t("bar.standard-drink-region-us") }}</option>
                    </select>
                    <p class="form-input-hint">{{ $t("bar.standard-drink-region-hint") }}</p>
                </div>
            </div>
            <div class="form-group">
                <label class="form-label" for="slug">{{ $t("bar.url") }}:</label>
                <input id="slug" v-model.trim="bar.slug" class="form-input" type="text" pattern="(?![0-9]+$)[\p{L}\p{N}_\-]+" :title="t('learn.slugNote')" />
                <small>{{ t("learn.slugNote") }}</small>
                <p class="form-input-hint">
                    {{ $t("bar.url-menu-hint") }} <span v-show="urlWithSlug">{{ $t("bar.url-help", { url: urlWithSlug }) }}</span>
                </p>
            </div>
            <div class="form-group">
                <label class="form-label" for="description">{{ $t("description") }}:</label>
                <textarea id="description" v-model="bar.description" rows="5" class="form-input"></textarea>
            </div>
            <div class="form-group">
                <SaltRimCheckbox
                    id="toggle-invite"
                    v-model="enableInvites"
                    :label="$t('bars.enable-invites')"
                    :description="$t('bars.enable-invites-description')"
                ></SaltRimCheckbox>
            </div>
            <div class="form-group">
                <SaltRimCheckbox id="toggle-is-public" v-model="bar.is_public" :label="$t('bars.is-public')" :description="$t('bars.is-public-description')"></SaltRimCheckbox>
            </div>
            <div class="form-group" v-if="bar.id">
                <div class="alert alert--info">
                    <p>{{ $t("bars.optimization-description") }}</p>
                    <button type="button" class="button button--dark" @click="runBarOptimize"><OverlayLoader v-if="isOptimizationRunning" />{{ $t("bars.optimize") }}</button>
                </div>
            </div>
        </div>
        <h3 class="form-section-title">{{ $t("bars.logo") }}</h3>
        <ImageUpload ref="imagesUpload" :images="bar.images ?? []" :max-images="1" />
        <div class="form-actions">
            <RouterLink class="button button--outline" :to="{ name: 'bars' }">{{ $t("cancel") }}</RouterLink>
            <button type="submit" class="button button--dark">{{ $t("save") }}</button>
        </div>
    </form>
</template>
<script setup lang="ts">
import { ref, computed, useTemplateRef } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useI18n } from "vue-i18n";
import { useTitle } from "@/composables/title";
import { useSaltRimToast } from "@/composables/toast";
import { useConfirm } from "@/composables/confirm";
import AppState from "../../AppState";
import OverlayLoader from "./../OverlayLoader.vue";
import PageHeader from "./../PageHeader.vue";
import BarAssistantClient from "@/api/BarAssistantClient";
import ImageUpload from "../ImageUpload.vue";
import { barBus } from "@/composables/eventBus";
import type { components } from "@/api/api";
import { useImageUpload } from "@/composables/useImageUpload";
import SaltRimCheckbox from "../SaltRimCheckbox.vue";

type Bar = components["schemas"]["Bar"];
type BarRequest = components["schemas"]["BarRequest"];
type BarOptionsEnum = components["schemas"]["BarOptionsEnum"];

const toast = useSaltRimToast();
const { t,locale } = useI18n();
const route = useRoute();
const router = useRouter();
const editId = route.query.id;
const uploader = useImageUpload();
const bar = ref<Bar>({
    settings: {
        standard_drink_region: "uk",
        academy_enabled: true,
        default_units:"ml",
        default_currency:locale.value==="zh-CN"?"CNY":undefined,
    },
} as Bar);
const confirm = useConfirm();
const imagesUpload = useTemplateRef("imagesUpload");
const isLoading = ref(false);
const selectedOptions = ref<BarOptionsEnum>("cocktails");
const enableInvites = ref(true);
const isOptimizationRunning = ref(false);
const isDataSyncRunning = ref(false);
const availableUnits = ref([
    { value: "ml", text: t("unit.ml-full") },
    { value: "oz", text: t("unit.oz-full") },
    { value: "cl", text: t("unit.cl-full") },
]);
const importOptions = ref([
    { name: t("bars.import-base-cocktails"), value: "cocktails" as BarOptionsEnum },
    { name: t("bars.import-base-ingredients"), value: "ingredients" as BarOptionsEnum },
]);

const urlWithSlug = computed(() => {
    if (!bar.value.slug) {
        return null;
    }

    return `${window.location.origin}/bars/${bar.value.slug}`;
});

async function submit() {
    const postData = {
        name: bar.value.name,
        subtitle: bar.value.subtitle,
        description: bar.value.description,
        enable_invites: enableInvites.value,
        academy_enabled: bar.value.settings.academy_enabled,
        is_public: bar.value.is_public,
        slug: bar.value.slug || null,
        default_units: bar.value.settings.default_units,
        default_currency: bar.value.settings.default_currency,
        standard_drink_region: bar.value.settings.standard_drink_region,
        images: [],
    } as BarRequest;

    if (imagesUpload.value) {
        const imageResources = await uploader.saveImages(imagesUpload.value);
        postData.images = imageResources.map((img: any) => img.id);
    }

    const appState = new AppState();

    isLoading.value = true;
    if (bar.value.id) {
        try {
            await BarAssistantClient.updateBar(bar.value.id, postData);
            const data = (await BarAssistantClient.getBar(bar.value.id))?.data;
            if (data) {
                if (data.id === appState.bar.id) {
                    appState.setBar(data);
                    barBus.emit("barUpdated", data);
                }
                toast.default(t("bars.edit-success", { name: data.name }));
                router.push({ name: "bars" });
            }
        } catch (e: any) {
            toast.error(e.message);
        } finally {
            isLoading.value = false;
        }
    } else {
        if (selectedOptions.value) {
            postData.options = selectedOptions.value;
        }

        try {
            const barId = (await BarAssistantClient.saveBar(postData)) ?? null;
            if (barId) {
                toast.default(t("bars.add-success", { name: bar.value.name }));
                router.push({ name: "bars" });
            }
        } catch (e: any) {
            toast.error(e.message);
        } finally {
            isLoading.value = false;
        }
    }
}

async function runBarOptimize() {
    confirm.show(t("bars.confirm-optimization"), {
        onResolved: async (dialog: any) => {
            isOptimizationRunning.value = true;
            toast.default(t("bars.optimization-started", { name: bar.value.name }));
            dialog.close();
            await BarAssistantClient.optimizeBar(bar.value.id);
            isOptimizationRunning.value = false;
        },
    });
}

async function runBarDatapackSync() {
    confirm.show(t("bars.confirm-datapack-sync"), {
        onResolved: async (dialog: any) => {
            isDataSyncRunning.value = true;
            toast.default(t("bars.datapack-sync-started", { name: bar.value.name }));
            dialog.close();
            await BarAssistantClient.datapackSync(bar.value.id);
            isDataSyncRunning.value = false;
        },
    });
}

async function init() {
    useTitle(t("bars.bar"));

    if (editId) {
        isLoading.value = true;
        try {
            const data = (await BarAssistantClient.getBar(Number(editId)))?.data;
            if (!data?.access.can_edit) {
                toast.error(t("nativeUi.adminOnly"));
                return router.replace({ name: "bars" });
            }
            bar.value = data;
            enableInvites.value = data.invite_code != null;
        } catch (e: any) {
            toast.error(e.message);
            router.replace({ name: "bars" });
        } finally {
            isLoading.value = false;
        }
    }
}

init();
</script>

<style scoped>
.dark-theme form :deep(.form-input-hint) {
    color: var(--clr-gray-300);
}
</style>
