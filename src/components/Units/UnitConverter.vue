<script setup lang="ts">
import { useBarLanguage } from "@/composables/useBarLanguage";
const { measured } = useBarLanguage();
import { ref, provide } from "vue";
import type { UnitIngredient } from "../../composables/useUnits";
import AppState from "../../AppState";

const emit = defineEmits<{
    unitChanged: [unit: "ml" | "oz" | "cl"];
}>();
const appState = new AppState();
const currentUnit = ref<"ml" | "oz" | "cl">("ml");
if (appState.defaultUnit) {
    currentUnit.value = appState.defaultUnit;
}

function updateCurrentUnit(unit: "ml" | "oz" | "cl") {
    currentUnit.value = unit;
    appState.setDefaultUnits(unit);
    emit("unitChanged", currentUnit.value);
}

function printIngredient(ingredient: UnitIngredient): string {
    return measured(ingredient, currentUnit.value, 1);
}

provide("currentUnit", {
    currentUnit,
    updateCurrentUnit,
});
</script>
<template>
    <slot :current-unit="currentUnit" :print-ingredient="printIngredient"></slot>
</template>
