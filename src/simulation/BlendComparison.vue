<script setup lang="ts">
import { computed } from "vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { fmt, analyze, type Analysis, type Dose, type Inventory } from "./core/recipe";
import { glassOf, toolOf } from "./core/plan";
import type { Mix } from "./useWorkshop";
const props = defineProps<{ left: Mix; right: Mix; stock: Inventory; price: number | null; currency?: string }>();
const { t, name, itemName, qty, flavor, separator } = useBarLanguage();
const a = computed(() => analyze(props.left.parts, props.left.water, props.stock, props.price));
const b = computed(() => analyze(props.right.parts, props.right.water, props.stock, props.price));
const metrics = computed(
    () =>
        [
            { label: "lab.total", key: "total", unit: "ml" },
            { label: "lab.abv", key: "abv", unit: "%" },
            { label: "lab.ethanol", key: "ethanol", unit: "ml" },
            { label: "lab.water", key: "water", unit: "ml" },
            { label: "lab.cost", key: "cost", unit: props.currency ?? "" },
        ] as const,
);
const ingredients = computed(() => [...new Set([...props.left.parts, ...props.right.parts].map((p) => p.id))]);
const notes = computed(() => [...new Set([...a.value.flavors, ...b.value.flavors].map((f) => f.name))]);
const percent = (s: Analysis, key: string) => s.flavors.find((f) => f.name === key)?.percent ?? 0;
const priceDiff = computed(() => a.value.missingPrices + b.value.missingPrices > 0);
function diff(x: number | null, y: number | null) {
    if (x === null || y === null) return "—";
    const delta = fmt(y - x);
    return (delta > 0 ? "+" : "") + delta;
}
function parts(mix: Mix, id: number) {
    return mix.parts.filter((p) => p.id === id);
}
function ml(list: Dose[]) {
    if (list.some((p) => !p.ml)) return null;
    return list.reduce((n, p) => n + p.ml, 0);
}
function label(mix: Mix, id: number, total: number) {
    const list = parts(mix, id);
    const n = ml(list);
    return list.length ? list.map((p) => qty(p)).join(" + ") + (n && total ? " · " + fmt((n * 100) / total) + "%" : "") : "—";
}
</script>
<template>
    <div class="scroll">
        <table class="duet tabular">
            <thead>
                <tr>
                    <th>{{ t("lab.formula") }}</th>
                    <th>A · {{ left.name || t("lab.base") }}</th>
                    <th>B · {{ right.name || t("lab.currentTrial") }}</th>
                    <th>Δ {{ t("lab.diff") }}</th>
                </tr>
            </thead>
            <tbody>
                <tr>
                    <th>{{ t("lab.color") }}</th>
                    <td v-for="(x, i) in [a, b]" :key="i">
                        <template v-if="x.total">
                            <div class="swatch" :style="{ background: x.color, opacity: Math.max(0.5, x.opacity) }"></div>
                            {{ x.color }}
                        </template>
                        <template v-else>—</template>
                    </td>
                    <td></td>
                </tr>
                <tr v-for="meta in metrics" :key="meta.key">
                    <th>
                        {{ t(meta.label) }} <small>{{ meta.unit }}</small>
                    </th>
                    <td>{{ a[meta.key] === null ? "—" : fmt(a[meta.key]!) }}</td>
                    <td>{{ b[meta.key] === null ? "—" : fmt(b[meta.key]!) }}</td>
                    <td :class="{ changed: a[meta.key] !== b[meta.key] }">{{ meta.key === "cost" && priceDiff ? "—" : diff(a[meta.key], b[meta.key]) }}</td>
                </tr>
                <tr>
                    <th>{{ t("learn.methods") }}</th>
                    <td v-for="(mix, i) in [left, right]" :key="i">{{ mix.method ? name(mix.method) : "—" }}</td>
                    <td>{{ left.method?.id !== right.method?.id ? "≠" : "=" }}</td>
                </tr>
                <tr>
                    <th>{{ t("learn.glasses") }}</th>
                    <td v-for="(mix, i) in [left, right]" :key="i">{{ itemName(glassOf(mix.glass)) }}</td>
                    <td>{{ left.glass !== right.glass ? "≠" : "=" }}</td>
                </tr>
                <tr>
                    <th>{{ t("learn.tools") }}</th>
                    <td v-for="(mix, i) in [left, right]" :key="i">{{ mix.tools.map((id) => itemName(toolOf(id))).join(separator) || "—" }}</td>
                    <td></td>
                </tr>
                <tr class="break">
                    <th colspan="4">{{ t("lab.dose") }} · {{ t("lab.percentage") }}</th>
                </tr>
                <tr v-for="id in ingredients" :key="id">
                    <th>{{ name(stock.get(id)!) }}</th>
                    <td>{{ label(left, id, a.base) }}</td>
                    <td>{{ label(right, id, b.base) }}</td>
                    <td :class="{ changed: label(left, id, a.base) !== label(right, id, b.base) }">{{ diff(ml(parts(left, id)), ml(parts(right, id))) }} <small>ml</small></td>
                </tr>
                <tr class="break">
                    <th colspan="4">{{ t("lab.diffFlavors") }} · %</th>
                </tr>
                <tr v-for="key in notes" :key="key">
                    <th>{{ flavor(key) }}</th>
                    <td v-for="(s, i) in [a, b]" :key="i">
                        <div class="track"><i :style="{ width: percent(s, key) + '%' }"></i></div>
                        {{ percent(s, key) }}%
                    </td>
                    <td :class="{ changed: percent(a, key) !== percent(b, key) }">{{ diff(percent(a, key), percent(b, key)) }}</td>
                </tr>
            </tbody>
        </table>
    </div>
    <small>{{ t("lab.known") }} {{ priceDiff ? t("lab.missing") : "" }}</small>
</template>
<style scoped>
.duet {
    width: 100%;
    min-width: 540px;
    border-collapse: collapse;
    font-size: 0.92rem;
}
.duet th,
.duet td {
    padding: 0.7rem 0.75rem;
    border-bottom: 1px solid var(--line);
    line-height: 1.5;
    text-align: left;
    word-break: break-word;
}
.duet tr th:first-child {
    width: 24%;
}
.duet tr td:nth-child(2),
.duet tr td:nth-child(3) {
    width: 30%;
}
.duet tbody tr:not(.break):hover {
    background: var(--tint);
}
.duet .break,
.duet thead th {
    background: var(--tint);
    color: var(--ink);
    font-weight: 650;
}
.duet th {
    color: var(--muted);
}
.duet .changed {
    color: var(--copper);
    font-weight: 650;
}
.swatch {
    display: inline-block;
    vertical-align: middle;
    border-radius: 4px;
    width: 34px;
    height: 22px;
    border: 1px solid var(--line);
    margin-right: 8px;
}
.track {
    display: inline-block;
    width: 45%;
    min-width: 32px;
    height: 7px;
    border-radius: 3px;
    vertical-align: middle;
    background: var(--line);
    margin-right: 0.48rem;
}
.track i {
    display: block;
    height: 100%;
    background: var(--muted);
    border-radius: 3px;
}
td:nth-child(3) .track i {
    background: var(--copper);
}
@media (max-width: 635px) {
    .duet {
        min-width: 0;
        table-layout: fixed;
        font-size: 0.84rem;
    }
    .duet th,
    .duet td {
        padding: 0.55rem 0.23rem;
        overflow-wrap: anywhere;
    }
    .duet thead th:first-child {
        width: 28%;
    }
    .duet thead th:nth-child(2),
    .duet thead th:nth-child(3) {
        width: 26%;
    }
    .duet thead th:last-child {
        width: 20%;
    }
    .swatch,
    .track {
        display: block;
        width: 95%;
        margin: 0 0 0.32rem;
    }
    .swatch {
        height: 17px;
    }
}
@media (max-width: 350px) {
    .duet {
        font-size: 0.8rem;
    }
    .duet thead tr th:is(:first-child, :nth-child(2), :nth-child(3), :last-child) {
        width: 25%;
    }
    .duet th,
    .duet td {
        padding-inline: 0.15rem;
    }
}
</style>
