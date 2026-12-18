<script setup lang="ts">
import { useI18n } from "vue-i18n";
import type { components } from "@/api/api";

type RatioEntry = NonNullable<components["schemas"]["CocktailWorkshopAnalysis"]["metrics"]["ratio_bar"]>[number];
type TraceEntry = NonNullable<components["schemas"]["CocktailWorkshopAnalysis"]["metrics"]["trace_ingredients"]>[number];

const { t } = useI18n();

defineProps<{
    entries: RatioEntry[];
    trace: TraceEntry[];
}>();

const fallbackColors = ["#f0a30a", "#8e44ad", "#27ae60", "#2980b9", "#c0392b", "#16a085", "#d35400", "#7f8c8d"];

function colorFor(entry: RatioEntry, index: number): string {
    return entry.color || fallbackColors[index % fallbackColors.length];
}
</script>

<template>
    <div v-if="entries.length > 0" class="workshop-ratio-bar">
        <div class="workshop-ratio-bar__bar">
            <div
                v-for="(entry, index) in entries"
                :key="entry.ingredient_id ?? 'entry-' + index"
                class="workshop-ratio-bar__segment"
                :style="{ width: entry.percentage + '%', backgroundColor: colorFor(entry, index) }"
                :title="entry.name + ' · ' + entry.percentage + '%'"
            ></div>
        </div>
        <ul class="workshop-ratio-bar__legend">
            <li v-for="(entry, index) in entries" :key="entry.ingredient_id ?? 'legend-' + index" class="workshop-ratio-bar__legend__item">
                <span class="workshop-ratio-bar__legend__swatch" :style="{ backgroundColor: colorFor(entry, index) }"></span>
                <span class="workshop-ratio-bar__legend__name">{{ entry.name }}</span>
                <small>{{ entry.percentage }}% &middot; {{ entry.volume_ml }} ml</small>
            </li>
        </ul>
        <p v-if="trace.length > 0" class="workshop-ratio-bar__trace">
            <template v-for="(traceEntry, index) in trace" :key="traceEntry.ingredient_id ?? 'trace-' + index">
                {{ traceEntry.name }} {{ traceEntry.amount }} {{ traceEntry.units }}<template v-if="index + 1 !== trace.length">, </template>
            </template>
            <small> {{ t("workshop.trace-hint") }}</small>
        </p>
    </div>
</template>

<style scoped>
.workshop-ratio-bar__bar {
    display: flex;
    height: 14px;
    border-radius: 7px;
    overflow: hidden;

    & .workshop-ratio-bar__segment {
        min-width: 2px;
    }
}

.workshop-ratio-bar__legend {
    list-style: none;
    margin: 10px 0 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;

    & .workshop-ratio-bar__legend__item {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 0.9rem;

        & small {
            color: var(--color-text-muted, #888);
            margin-left: auto;
        }
    }

    & .workshop-ratio-bar__legend__swatch {
        width: 12px;
        height: 12px;
        border-radius: 3px;
        flex-shrink: 0;
    }

    & .workshop-ratio-bar__legend__name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
}

.workshop-ratio-bar__trace {
    margin: 10px 0 0 0;
    font-size: 0.85rem;
    color: var(--color-text-muted, #888);

    & small {
        display: block;
    }
}
</style>
