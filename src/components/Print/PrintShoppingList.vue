<template>
    <div class="list-print-container">
        <h3>{{ $t("your-shopping-list") }}</h3>
        <ul>
            <li v-for="ingredient in list" :key="ingredient.ingredient.id">
                <div class="checkbox"></div>
                <div class="name">{{ localName(ingredient.ingredient) }} x{{ ingredient.quantity }}</div>
            </li>
        </ul>
        <div class="list-print-footer">{{ $t('ui.generatedBy') }}</div>
    </div>
</template>
<script setup lang="ts">
import {useBarLanguage} from "@/composables/useBarLanguage";
const {name:localName}=useBarLanguage();
import { ref, nextTick } from "vue";
import AppState from "@/AppState";
import BarAssistantClient from "@/api/BarAssistantClient";
import { useSaltRimToast } from "@/composables/toast";
import type { components } from "@/api/api";

type ShoppingListItem = components["schemas"]["ShoppingList"];

const appState = new AppState();
const toast = useSaltRimToast();

const list = ref<ShoppingListItem[]>([]);
const printReady = ref(false);

BarAssistantClient.getShoppingList(appState.user.id as number)
    .then((response) => {
        list.value = response?.data ?? [];
        printReady.value = true;

        nextTick(() => {
            window.print();
        });

        window.addEventListener("afterprint", () => {
            nextTick(() => {
                window.close();
            });
        });
    })
    .catch((e) => {
        toast.error(e.message);
    });
</script>

<style scoped>
.list-print-container {
    color: #000;
    font-size: 0.7rem;
    border: 1px dotted #000;
    padding: 10px;
    background-color: #fff;
    margin: 20px auto;
    max-width: 700px;
}

.list-print-container ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: 1fr 1fr;
}

.list-print-container ul li {
    display: flex;
    align-items: center;
    gap: var(--gap-size-2);
    margin-bottom: 10px;
}

h3 {
    border-bottom: 3px double #333;
    text-align: center;
    font-family: var(--font-heading);
    font-size: 1.5rem;
    margin-bottom: 20px;
}

.checkbox {
    width: 25px;
    height: 25px;
    border: 2px solid #000;
    flex-grow: 0;
    flex-shrink: 0;
}

.list-print-footer {
    text-align: center;
    font-size: 0.6rem;
    margin-top: 10px;
}
</style>
