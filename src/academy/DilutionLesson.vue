<script setup lang="ts">
import { computed, reactive } from "vue";
import { fmt, strengthFromVolume } from "@/simulation/core/recipe";
import { useBarLanguage } from "@/composables/useBarLanguage";
const { t } = useBarLanguage();
const values = reactive({ liquor: 30, strength: 40, mixer: 70, water: 0 });
const total = computed(() => values.liquor + values.mixer + values.water);
const pure = computed(() => (values.liquor * values.strength) / 100);
const strength = computed(() => strengthFromVolume(pure.value, total.value));
const sliders = { liquor: 150, strength: 100, mixer: 350, water: 120 };
</script>
<template>
    <section class="sheet stack">
        <h3>{{ t("school.calculator") }}</h3>
        <div class="fields">
            <label v-for="(max, k) in sliders" :key="k">
                <span class="spread"
                    >{{ t("school." + k) }}<b>{{ values[k] }}</b></span
                >
                <input type="range" :max="max" min="0" v-model.number="values[k]" />
            </label>
        </div>
        <div class="mixture" aria-hidden="true"><i :style="{ flex: values.liquor }"></i><i :style="{ flex: values.mixer }"></i><i :style="{ flex: values.water }"></i></div>
        <div class="spread tabular">
            <span
                >{{ t("school.volume") }} <b>{{ total }} ml</b></span
            >
            <span
                >{{ t("school.pure") }} <b>{{ fmt(pure) }} ml</b></span
            >
            <span
                >{{ t("school.abv") }} <b>{{ strength === null ? "—" : strength + "%" }}</b></span
            >
        </div>
    </section>
</template>
<style scoped>
.mixture {
    display: flex;
    border-radius: 0.2rem;
    overflow: hidden;
    height: 0.72rem;
    background: var(--tint);
}
.mixture i {
    background: #b67738;
}
.mixture i + i {
    background: #e5b880;
}
.mixture i + i + i {
    background: #89b0ca;
}
label span b {
    color: var(--ink);
}
input {
    width: 100%;
}
</style>
