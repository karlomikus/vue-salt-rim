<script setup lang="ts">
import { useI18n } from "vue-i18n";
import type { WorkshopRow } from "@/composables/cocktail/useRecipeWorkshop";

const { t } = useI18n();

defineProps<{
    row: WorkshopRow;
    index: number;
}>();

const emit = defineEmits<{
    remove: [];
    edit: [];
}>();
</script>

<template>
    <li :data-id="row.key" class="workshop-ingredient-row block-container">
        <div class="drag-handle" :title="t('workshop.drag-to-reorder')"></div>
        <div class="workshop-ingredient-row__content">
            <span v-if="row.ingredient" class="workshop-ingredient-row__name">
                <small v-if="row.ingredient.category">{{ row.ingredient.category }}</small>
                {{ row.ingredient.name }}
            </span>
            <a v-else href="#" @click.prevent="emit('edit')">
                {{ t("workshop.select-ingredient") }}
            </a>
            <br>
            <a href="#" @click.prevent="emit('edit')">{{ t("edit") }}</a>
            &middot;
            <a href="#" @click.prevent="emit('remove')">{{ t("remove") }}</a>
            <span v-if="row.optional" class="workshop-ingredient-row__optional">{{ t("optional") }}</span>
        </div>
        <div class="workshop-ingredient-row__details">
            <p class="workshop-ingredient-row__amount">{{ row.amount }} {{ row.units }}</p>
            <p v-if="row.note" class="workshop-ingredient-row__note">{{ row.note }}</p>
        </div>
    </li>
</template>

<style scoped>
.workshop-ingredient-row {
    display: flex;
    gap: 10px;
    padding: 10px;
}

.workshop-ingredient-row__content {
    flex: 1;
    flex-direction: column;
    min-width: 0;
}

.workshop-ingredient-row__header {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
}

.workshop-ingredient-row__name {
    font-weight: bold;

    & small {
        display: block;
        font-weight: normal;
        color: var(--color-text-muted, #888);
    }
}

.workshop-ingredient-row__optional {
    font-size: 0.8rem;
    color: var(--color-text-muted, #888);
}

.workshop-ingredient-row__details {
    margin-top: 6px;

    & p {
        margin: 0;
    }
}

.workshop-ingredient-row__amount {
    font-weight: bold;
}

.workshop-ingredient-row__note {
    font-size: 0.85rem;
    color: var(--color-text-muted, #888);
}

.workshop-ingredient-row__actions {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 8px;
    font-size: 0.85rem;
}
</style>
