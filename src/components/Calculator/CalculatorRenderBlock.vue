<script setup lang="ts">
import type { components } from "@/api/api";
import { useCalculatorLanguage } from "@/composables/useCalculatorLanguage";

type CalculatorBlock = components["schemas"]["CalculatorBlock"];

interface CalculatorFormulaEvaluation {
    block: CalculatorBlock;
    result: string | null;
}

const calculatorText = useCalculatorLanguage();
defineProps<{
    name: string;
    evaluatedBlock: CalculatorFormulaEvaluation;
}>();
</script>

<template>
    <div class="calculator__evaluated__block">
        <header class="calculator__evaluated__block__label">{{ calculatorText(name, evaluatedBlock.block.label) }}:</header>
        <div v-if="evaluatedBlock.result !== null" class="calculator__evaluated__block__result">
            {{ evaluatedBlock.block.settings.prefix }} {{ evaluatedBlock.result }} {{ calculatorText(name, evaluatedBlock.block.settings.suffix ?? "") }}
        </div>
        <small v-else>{{ $t("nativeUi.calculationUnavailable") }}</small>
        <small v-show="evaluatedBlock.block.description !== null" class="calculator__evaluated__block__description">{{ calculatorText(name, evaluatedBlock.block.description ?? "") }}</small>
    </div>
</template>

<style scoped>
.calculator__evaluated__block {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
}

.calculator__evaluated__block__label {
    font-size: 0.85rem;
    margin: 0;
}

.calculator__evaluated__block__result {
    font-size: 1.5rem;
    line-height: 1;
    font-weight: var(--fw-bold);
}

.calculator__evaluated__block__description {
    font-size: 0.85rem;
    color: var(--clr-gray-400);
}
</style>
