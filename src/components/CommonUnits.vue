<script setup lang="ts">
import { useBarLanguage } from "@/composables/useBarLanguage";
const { term } = useBarLanguage();
const units = ["ml", "oz", "cl", "dashes", "barspoon", "drops", "topup", "leaves", "sprig", "slice", "pinch", "whole", "g", "part"];
</script>
<template>
    <datalist id="common-units">
        <option v-for="unit in units" :key="unit" :value="unit" :label="term(unit, 'units')" />
    </datalist>
</template>
