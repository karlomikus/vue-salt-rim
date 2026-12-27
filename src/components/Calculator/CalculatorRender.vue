<script setup lang="ts">
import type { components } from "@/api/api";
import { parser } from "mathjs";
import { computed, ref } from "vue";
import { useCalculatorLanguage } from "@/composables/useCalculatorLanguage";
import CalculatorRenderBlock from "./CalculatorRenderBlock.vue";
import { micromark } from "micromark";

type Calculator = components["schemas"]["Calculator"];
type CalculatorBlock = components["schemas"]["CalculatorBlock"];

interface CalculatorFormulaEvaluation {
    block: CalculatorBlock;
    result: string | null;
}

const mathParser = parser();
const props = defineProps<{
    calculator: Calculator;
}>();

const calculatorText = useCalculatorLanguage();
const inputs = ref(props.calculator.blocks.filter((input) => input.type === "input").map((input) => ({ ...input })));
const evaluations = props.calculator.blocks.filter((input) => input.type === "eval").sort((a, b) => a.sort - b.sort);

const parsedDescription = computed(() => {
    if (!props.calculator.description) {
        return null;
    }

    return micromark(calculatorText(props.calculator.name, props.calculator.description));
});

const resolvedCalculations = computed<CalculatorFormulaEvaluation[]>(() => {
    inputs.value.forEach((input) => {
        mathParser.set(input.variable_name, input.value);
    });

    return evaluations.map((evl) => {
        return {
            block: evl,
            error: null,
            result: resolveCalculation(evl),
        };
    });
});

function resolveCalculation(evaluation: CalculatorBlock): string | null {
    let result = null;
    try {
        result = mathParser.evaluate(evaluation.value);
    } catch (e: any) {}

    mathParser.set(evaluation.variable_name, result);

    const value = parseFloat(result);
    return Number.isFinite(value) ? value.toFixed(evaluation.settings.decimal_places ?? 0) : null;
}
</script>

<template>
    <div class="calculator">
        <h3 class="calculator__title">{{ calculatorText(calculator.name) }}</h3>
        <div class="has-markdown" v-html="parsedDescription"></div>
        <div class="calculator__inputs">
            <div class="form-group" v-for="input in inputs" :key="input.sort">
                <label class="form-label form-label--required" :for="'calculator-render-' + calculator.id + '-' + input.sort"
                    >{{ input.settings.prefix }} {{ calculatorText(calculator.name, input.label) }} {{ calculatorText(calculator.name, input.settings.suffix ?? "") }}</label
                >
                <input :id="'calculator-render-' + calculator.id + '-' + input.sort" class="form-input form-input--small" type="text" v-model="input.value" />
            </div>
        </div>
        <div class="calculator__evaluations">
            <CalculatorRenderBlock v-for="evl in resolvedCalculations" :key="evl.block.sort" :name="calculator.name" :evaluated-block="evl" />
        </div>
    </div>
</template>

<style scoped>
.calculator {
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-2);
}

.calculator__inputs {
    padding-bottom: var(--gap-size-3);
}

.calculator__evaluations {
    display: grid;
    gap: var(--gap-size-3);
}

.calculator__title {
    font-size: 1.25rem;
    font-weight: var(--fw-bold);
}
</style>
