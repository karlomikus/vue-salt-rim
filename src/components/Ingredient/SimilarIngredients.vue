<template>
    <div class="similar-ingredients-wrapper">
        <OverlayLoader v-if="isLoading" />
        <div class="salt-rim-list" v-if="similarIngredients.length > 0">
            <IngredientListItem v-for="ingredient in similarIngredients" :key="ingredient.id" :ingredient="ingredient" size="small"></IngredientListItem>
        </div>
        <EmptyState v-else>
            {{ $t("ingredient.no-similar") }}
        </EmptyState>
    </div>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import BarAssistantClient from "@/api/BarAssistantClient";
import OverlayLoader from "@/components/OverlayLoader.vue";
import EmptyState from "../EmptyState.vue";
import IngredientListItem from "./IngredientListItem.vue";
import type { components } from "@/api/api";

type Ingredient = components["schemas"]["Ingredient"];
type IngredientBasic = components["schemas"]["IngredientBasic"];

const modelValue = defineModel<Ingredient>();

const isLoading = ref(false);
const similarIngredients = ref<IngredientBasic[]>([]);

async function fetchSimilar() {
    if (!modelValue.value?.id) {
        return;
    }

    isLoading.value = true;
    try {
        similarIngredients.value = (await BarAssistantClient.getSimilarIngredients(modelValue.value.id.toString()))?.data ?? [];
    } catch (e) {
        similarIngredients.value = [];
    } finally {
        isLoading.value = false;
    }
}

watch(() => modelValue.value, fetchSimilar, { immediate: true });
</script>
