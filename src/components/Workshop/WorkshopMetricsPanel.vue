<script setup lang="ts">
import { useI18n } from "vue-i18n";
import type { components } from "@/api/api";

type Metrics = NonNullable<components["schemas"]["CocktailWorkshopAnalysis"]["metrics"]>;
type Glass = components["schemas"]["Glass"];

const { t } = useI18n();

defineProps<{
    metrics: Metrics | null;
    glass: Glass | null;
}>();

function glassFitLabel(status: string | undefined): string {
    if (status === "under") {
        return t("workshop.glass-fit-under");
    }

    if (status === "overflow") {
        return t("workshop.glass-fit-overflow");
    }

    return t("workshop.glass-fit-good");
}
</script>

<template>
    <div class="workshop-metrics">
        <div v-if="!metrics" class="workshop-metrics__empty">{{ t("workshop.metrics-empty") }}</div>
        <template v-else>
            <div class="workshop-metrics__grid">
                <div class="workshop-metrics__stat">
                    <span class="workshop-metrics__stat__label">{{ t("workshop.abv") }}</span>
                    <span class="workshop-metrics__stat__value">{{ metrics.abv != null ? metrics.abv + "%" : "&ndash;" }}</span>
                </div>
                <div class="workshop-metrics__stat">
                    <span class="workshop-metrics__stat__label">{{ t("workshop.volume") }}</span>
                    <span class="workshop-metrics__stat__value">{{ metrics.volume_ml }} ml</span>
                    <small v-if="metrics.diluted_volume_ml !== metrics.volume_ml">{{ t("workshop.diluted-volume") }}: {{ metrics.diluted_volume_ml }} ml</small>
                </div>
                <div class="workshop-metrics__stat">
                    <span class="workshop-metrics__stat__label">{{ t("workshop.alcohol-units") }}</span>
                    <span class="workshop-metrics__stat__value">{{ metrics.alcohol_units }}</span>
                </div>
                <div class="workshop-metrics__stat">
                    <span class="workshop-metrics__stat__label">{{ t("workshop.calories") }}</span>
                    <span class="workshop-metrics__stat__value">{{ metrics.calories }}</span>
                </div>
            </div>

            <div v-if="metrics.glass_fit" class="workshop-metrics__glass-fit">
                <div class="workshop-metrics__glass-fit__header">
                    <span>{{ t("workshop.glass-fit") }}</span>
                    <span :class="'workshop-metrics__glass-fit__status workshop-metrics__glass-fit__status--' + metrics.glass_fit.status">
                        {{ glassFitLabel(metrics.glass_fit.status) }}
                    </span>
                </div>
                <div class="workshop-metrics__glass-fit__bar">
                    <div
                        class="workshop-metrics__glass-fit__fill"
                        :class="'workshop-metrics__glass-fit__fill--' + metrics.glass_fit.status"
                        :style="{ width: Math.min(metrics.glass_fit.fill_percentage ?? 0, 100) + '%' }"
                    ></div>
                </div>
                <small>{{ metrics.glass_fit.diluted_volume_ml }} / {{ metrics.glass_fit.glass_volume_ml }} ml</small>
            </div>

            <div v-if="metrics.taste_descriptors && metrics.taste_descriptors.length > 0" class="workshop-metrics__taste">
                <span v-for="descriptor in metrics.taste_descriptors" :key="descriptor" class="workshop-metrics__taste__chip">{{ descriptor }}</span>
            </div>

            <p v-if="(metrics.missing_from_shelf_ingredient_ids?.length ?? 0) > 0" class="workshop-metrics__shelf">
                {{ t("workshop.missing-from-shelf", { count: metrics.missing_from_shelf_ingredient_ids?.length ?? 0 }) }}
            </p>
        </template>
    </div>
</template>

<style scoped>
.workshop-metrics__empty {
    color: var(--color-text-muted, #888);
    font-size: 0.9rem;
}

.workshop-metrics__grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 10px;
}

.workshop-metrics__stat {
    display: flex;
    flex-direction: column;

    & .workshop-metrics__stat__label {
        font-size: 0.8rem;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: var(--color-text-muted, #888);
    }

    & .workshop-metrics__stat__value {
        font-size: 1.2rem;
        font-weight: bold;
    }
}

.workshop-metrics__glass-fit {
    margin-top: 12px;

    & .workshop-metrics__glass-fit__header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 4px;
        font-size: 0.9rem;
    }

    & .workshop-metrics__glass-fit__status--good {
        color: var(--color-success, #27ae60);
    }

    & .workshop-metrics__glass-fit__status--under {
        color: var(--color-warning, #f0a30a);
    }

    & .workshop-metrics__glass-fit__status--overflow {
        color: var(--color-danger, #c0392b);
    }

    & .workshop-metrics__glass-fit__bar {
        height: 8px;
        border-radius: 4px;
        background: rgba(127, 127, 127, 0.2);
        overflow: hidden;
    }

    & .workshop-metrics__glass-fit__fill {
        height: 100%;

        &--good {
            background: var(--color-success, #27ae60);
        }

        &--under {
            background: var(--color-warning, #f0a30a);
        }

        &--overflow {
            background: var(--color-danger, #c0392b);
        }
    }
}

.workshop-metrics__taste {
    margin-top: 12px;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;

    & .workshop-metrics__taste__chip {
        font-size: 0.8rem;
        padding: 2px 10px;
        border-radius: 12px;
        background: rgba(127, 127, 127, 0.15);
    }
}

.workshop-metrics__shelf {
    margin: 12px 0 0 0;
    font-size: 0.85rem;
    color: var(--color-warning, #f0a30a);
}
</style>
