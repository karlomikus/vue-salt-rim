<script setup lang="ts">
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useConfirm } from "@/composables/confirm";
import SaltRimDialog from "@/components/Dialog/SaltRimDialog.vue";
import SaltRimSpinner from "@/components/SaltRimSpinner.vue";
import type { components } from "@/api/api";

type CocktailWorkshopIteration = components["schemas"]["CocktailWorkshopIteration"];

const { t } = useI18n();
const confirm = useConfirm();

const props = defineProps<{
    iterations: CocktailWorkshopIteration[];
    specSummary: string;
    isLogging: boolean;
}>();

const emit = defineEmits<{
    log: [payload: { tastingNotes: string | null; rating: number | null }];
    update: [iterationId: number, payload: { tastingNotes: string | null; rating: number | null }];
    restore: [iteration: CocktailWorkshopIteration];
    delete: [iterationId: number];
}>();

const showLogDialog = ref(false);
const editingIteration = ref<CocktailWorkshopIteration | null>(null);
const trialNotes = ref("");
const trialRating = ref<number | null>(null);

const ratingOptions = computed(() => {
    const options: { value: number; label: string }[] = [];

    for (let value = 0.5; value <= 5; value += 0.5) {
        options.push({ value: value, label: value.toString() });
    }

    return options;
});

const sortedIterations = computed(() => [...props.iterations].sort((a, b) => a.version - b.version));

function openLogDialog() {
    editingIteration.value = null;
    trialNotes.value = "";
    trialRating.value = null;
    showLogDialog.value = true;
}

function openEditDialog(iteration: CocktailWorkshopIteration) {
    editingIteration.value = iteration;
    trialNotes.value = iteration.tasting_notes ?? "";
    trialRating.value = iteration.rating ?? null;
    showLogDialog.value = true;
}

function submitTrial() {
    const payload = { tastingNotes: trialNotes.value.trim() || null, rating: trialRating.value };

    if (editingIteration.value) {
        emit("update", editingIteration.value.id, payload);
    } else {
        emit("log", payload);
    }

    showLogDialog.value = false;
}

function snapshotSummary(iteration: CocktailWorkshopIteration): string {
    return (iteration.ingredients_snapshot ?? [])
        .filter((entry) => entry.ingredient_id != null)
        .map((entry) => `${entry.amount ?? ""} ${entry.units ?? ""} ${entry.ingredient_name ?? ""}`.trim())
        .join(" · ");
}

function confirmDelete(iteration: CocktailWorkshopIteration) {
    confirm.show(t("workshop.iteration-delete-confirm"), {
        onResolved: (dialog: { close: () => void }) => {
            dialog.close();
            emit("delete", iteration.id);
        },
    });
}
</script>

<template>
    <div class="workshop-iterations">
        <button type="button" class="button button--outline" :disabled="isLogging" @click="openLogDialog">
            <SaltRimSpinner v-if="isLogging" :size="16" />
            {{ t("workshop.log-trial") }}
        </button>
        <p v-if="iterations.length === 0" class="workshop-iterations__empty">{{ t("workshop.no-trials") }}</p>
        <ol class="workshop-iterations__list">
            <li v-for="iteration in sortedIterations" :key="iteration.id" class="workshop-iterations__item block-container block-container--padded">
                <div class="workshop-iterations__item__header">
                    <strong>v{{ iteration.version }}</strong>
                    <span v-if="iteration.rating" class="workshop-iterations__item__rating">{{ iteration.rating }} &#9733;</span>
                    <span class="workshop-iterations__item__actions">
                        <a href="#" @click.prevent="openEditDialog(iteration)">{{ t("edit") }}</a>
                        &middot;
                        <a href="#" @click.prevent="emit('restore', iteration)">{{ t("workshop.restore") }}</a>
                        &middot;
                        <a href="#" @click.prevent="confirmDelete(iteration)">{{ t("remove") }}</a>
                    </span>
                </div>
                <p v-if="iteration.tasting_notes" class="workshop-iterations__item__notes">{{ iteration.tasting_notes }}</p>
                <p v-if="iteration.abv != null" class="workshop-iterations__item__facts">
                    {{ t("workshop.abv") }}: {{ iteration.abv }}%
                    <template v-if="iteration.volume_ml != null"> &middot; {{ iteration.volume_ml }} ml</template>
                </p>
                <small class="workshop-iterations__item__spec">{{ snapshotSummary(iteration) }}</small>
            </li>
        </ol>

        <SaltRimDialog v-model="showLogDialog">
            <template #trigger><span /></template>
            <template #dialog>
                <h3>{{ editingIteration ? t("workshop.edit-trial") : t("workshop.log-trial") }}</h3>
                <p class="form-input-hint">{{ specSummary }}</p>
                <div class="form-group">
                    <label class="form-label" for="workshop-trial-rating">{{ t("workshop.rating") }}:</label>
                    <select id="workshop-trial-rating" v-model="trialRating" class="form-select">
                        <option :value="null">{{ t("workshop.no-rating") }}</option>
                        <option v-for="option in ratingOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
                    </select>
                </div>
                <div class="form-group">
                    <label class="form-label" for="workshop-trial-notes">{{ t("workshop.trial-notes") }}:</label>
                    <textarea id="workshop-trial-notes" v-model="trialNotes" rows="4" class="form-input"></textarea>
                </div>
                <button type="button" class="button button--dark" style="width: 100%" @click="submitTrial">
                    {{ editingIteration ? t("update") : t("workshop.log-trial") }}
                </button>
            </template>
        </SaltRimDialog>
    </div>
</template>

<style scoped>
.workshop-iterations__empty {
    margin-top: 10px;
    color: var(--color-text-muted, #888);
    font-size: 0.9rem;
}

.workshop-iterations__list {
    list-style: none;
    margin: 10px 0 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.workshop-iterations__item {
    padding: 10px;

    & .workshop-iterations__item__header {
        display: flex;
        align-items: center;
        gap: 8px;

        & .workshop-iterations__item__rating {
            color: var(--color-warning, #f0a30a);
        }

        & .workshop-iterations__item__actions {
            margin-left: auto;
            font-size: 0.85rem;
            white-space: nowrap;
        }
    }

    & .workshop-iterations__item__notes {
        margin: 6px 0 0 0;
        font-size: 0.9rem;
        white-space: pre-wrap;
    }

    & .workshop-iterations__item__facts {
        margin: 4px 0 0 0;
        font-size: 0.85rem;
        color: var(--color-text-muted, #888);
    }

    & .workshop-iterations__item__spec {
        display: block;
        margin-top: 4px;
        font-size: 0.8rem;
        color: var(--color-text-muted, #888);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
}
</style>
