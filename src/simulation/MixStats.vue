<script setup lang="ts">
import { computed } from "vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { fmt, type Analysis, type Inventory } from "./core/recipe";
import { unitHandler } from "@/composables/useUnits";
const props = defineProps<{ stats: Analysis; capacity: number; stock: Inventory; currency?: string; ice?: number; compact?: boolean; separate?: number }>();
const { t, name, flavor, qty } = useBarLanguage();
const fill = computed(() => props.stats.total - (props.separate ?? 0));
const free = computed(() => fmt(props.capacity - fill.value - (props.ice ?? 0)));
</script>
<template>
    <section class="mix-stats stack tabular">
        <div class="metrics" :class="{ compact }">
            <div>
                <span>{{ t("lab.total") }}</span
                ><strong>{{ fmt(stats.total) }} <small>ml</small></strong>
            </div>
            <div>
                <span>{{ t("lab.abv") }}</span
                ><strong>{{ stats.abv === null ? "—" : stats.abv + "%" }}</strong>
            </div>
            <div>
                <span>{{ t("lab.ethanol") }}</span
                ><strong v-if="stats.ethanol !== null">{{ fmt(stats.ethanol) }} <small>ml</small></strong
                ><strong v-else>—</strong>
            </div>
            <div>
                <span>{{ t("lab.water") }}</span
                ><strong>{{ fmt(stats.water) }} <small>ml</small></strong>
            </div>
            <div>
                <span>{{ t("lab.cost") }}</span
                ><strong :title="t('lab.costBasis')">{{ stats.cost !== null && currency ? unitHandler.formatPrice(stats.cost, currency) : "—" }}</strong>
            </div>
            <div>
                <span>{{ t("lab.color") }}</span
                ><strong v-if="stats.total">
                    <i class="color" :style="{ background: stats.color, opacity: stats.opacity }"></i> <small>{{ stats.color }}</small> </strong
                ><strong v-else>—</strong>
            </div>
        </div>
        <div>
            <div class="spread">
                <small :class="{ warn: free < 0 }">{{ t(free < 0 ? "lab.over" : "lab.fits", { ml: Math.abs(free) }) }}</small
                ><small>{{ capacity }} ml</small>
            </div>
            <div class="meter">
                <i :style="{ width: Math.min(100, (fill / capacity) * 100) + '%', background: stats.color }"></i
                ><i v-if="ice" class="cold" :style="{ width: (ice / capacity) * 100 + '%' }"></i>
            </div>
        </div>
        <small v-if="stats.uncertain" class="warn">{{ t("lab.noAlcohol") }}</small>
        <small v-if="stats.unknownUnits.length">{{ t("lab.unmeasured") }} · {{ stats.unknownUnits.map((x) => name(stock.get(x.id)!)).join("、") }}</small>
        <small v-if="stats.estimated.length">{{ t("lab.estimated") }} · {{ stats.estimated.map((x) => qty(x) + " ≈ " + fmt(x.ml) + " ml").join(" · ") }}</small>
        <small v-if="stats.cost !== null && stats.missingPrices">{{ t("lab.unpriced", { n: stats.missingPrices }) }}</small>
        <small v-else-if="!compact && stats.cost === null">{{ t("lab.noPrice") }}</small>
        <div v-if="!compact" class="stack-sm">
            <h4>{{ t("lab.flavors") }}</h4>
            <div v-for="item in stats.flavors" :key="item.name" class="flavor">
                <span>{{ flavor(item.name) }}</span>
                <div class="meter"><i :style="{ width: item.percent + '%' }"></i></div>
                <span>{{ item.percent }}%</span>
            </div>
            <small v-if="!stats.flavors.length">{{ t("lab.noFlavor") }}</small>
            <small v-if="stats.qualitative.length">{{ t("lab.qualitative") }} · {{ stats.qualitative.map(flavor).join("、") }}</small>
            <small v-if="stats.flavors.length">{{ t("lab.known") }}</small>
        </div>
    </section>
</template>
<style scoped>
.mix-stats {
    container-type: inline-size;
}
.metrics {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.8rem 0.5rem;
}
.metrics.compact {
    grid-template-columns: repeat(2, minmax(0, 1fr));
}
@container (width < 260px) {
    .metrics {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
}
.metrics span {
    display: block;
    color: var(--muted);
    font-size: 0.82rem;
}
.metrics strong {
    font-size: 1.13rem;
    line-height: 1.5;
    overflow-wrap: anywhere;
}
.metrics small {
    font-weight: 400;
}
.meter {
    border-radius: 3px;
    background: var(--line);
    height: 7px;
    display: flex;
    overflow: hidden;
    margin: 0.3rem 0;
}
.meter i {
    display: block;
    background: var(--copper);
    transition: width 0.14s ease;
    box-shadow: inset 0 0 0 1px #64544124;
}
.meter .cold {
    background: #a7ccd2;
}
.color {
    display: inline-block;
    border-radius: 50%;
    width: 1rem;
    height: 1rem;
    vertical-align: middle;
    border: 1px solid var(--line);
}
.flavor {
    display: grid;
    grid-template-columns: 5.2em 1fr 4.5em;
    font-size: 0.88rem;
    gap: 0.6em;
    align-items: center;
}
.flavor span:last-child {
    text-align: right;
}
</style>
