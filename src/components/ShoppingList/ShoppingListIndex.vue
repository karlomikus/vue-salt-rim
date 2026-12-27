<script setup lang="ts">
import {useBarLanguage} from "@/composables/useBarLanguage";
const {name:localName}=useBarLanguage();
import { ref } from "vue";
import { useSaltRimToast } from "@/composables/toast";
import { useI18n } from "vue-i18n";
import BarAssistantClient from "@/api/BarAssistantClient";
import PageHeader from "@/components/PageHeader.vue";
import { unitHandler } from "@/composables/useUnits";
import ToggleIngredientShoppingCart from "../ToggleIngredientShoppingCart.vue";
import EmptyState from "../EmptyState.vue";
import OverlayLoader from "../OverlayLoader.vue";

import type { components } from "@/api/api";
import AppState from "../../AppState";
import { useTitle } from "@/composables/title";
type ShoppingList = components["schemas"]["ShoppingList"];
type Ingredient = components["schemas"]["Ingredient"];
interface ShoppingListItemWithFullIngredient extends ShoppingList {
    ingredientRef: Ingredient;
    quantity: number;
    saving?: boolean;
}

const { t } = useI18n();
const toast = useSaltRimToast();
const isLoading = ref(false);
const appState = new AppState();
const list = ref([] as ShoppingListItemWithFullIngredient[]);

useTitle(t("your-shopping-list"));

refreshShoppingList();

async function refreshShoppingList() {
    isLoading.value = true;
    try {
        const rows = (await BarAssistantClient.getShoppingList(appState.user.id))?.data ?? [];
        if (!rows.length) {
            return;
        }
        const ingredients = (await BarAssistantClient.getIngredients({
            "filter[id]": rows.map((row) => row.ingredient.id).join(","),
            include: "prices,ancestors",
            per_page: rows.length,
        }))?.data ?? [];
        const byId = new Map(ingredients.map((ingredient) => [ingredient.id, ingredient]));
        list.value = rows.map((row) => ({
            ...row,
            quantity: row.quantity ?? 1,
            ingredientRef: byId.get(row.ingredient.id)!,
        }));
    } catch (error) {
        toast.error((error as Error).message);
    } finally {
        isLoading.value = false;
    }
}

async function updateQuantity(row: ShoppingListItemWithFullIngredient, quantity: number) {
    if (quantity === row.quantity) {
        return;
    }
    row.saving = true;
    try {
        await BarAssistantClient.addToShoppingList(appState.user.id, {
            ingredients: [{ id: row.ingredient.id, quantity }],
        });
        row.quantity = quantity;
    } catch (error) {
        toast.error((error as Error).message);
    } finally {
        row.saving = false;
    }
}

async function enterQuantity(row: ShoppingListItemWithFullIngredient, event: Event) {
    const input = event.target as HTMLInputElement;
    if (Number.isSafeInteger(input.valueAsNumber) && input.valueAsNumber > 0) {
        await updateQuantity(row, input.valueAsNumber);
    } else {
        toast.error(t("nativeUi.positiveQuantity"));
    }
    input.value = String(row.quantity);
}

function removeItem(id: number) {
    list.value = list.value.filter((row) => row.ingredient.id !== id);
}

function shareFromFormat() {
    BarAssistantClient.shareShoppingList(appState.user.id).then((resp) => {
        navigator.clipboard.writeText(resp?.data.content ?? "").then(
            () => {
                toast.default(t("share.format-copied"));
            },
            () => {
                toast.error(t("share.format-copy-failed"));
            },
        );
    });
}
</script>

<template>
    <PageHeader>
        {{ t("your-shopping-list") }}
        <template #actions>
            <button type="button" class="button button--outline" @click="shareFromFormat()">{{ t("share.copy-md") }}</button>
            <RouterLink class="button button--dark" target="_blank" :to="{ name: 'print.shopping-list' }">{{ t("print") }}</RouterLink>
        </template>
    </PageHeader>
    <div class="shopping-list">
        <OverlayLoader v-if="isLoading" />
        <EmptyState v-if="list.length <= 0">
            {{ t("shopping-list-empty") }}
        </EmptyState>
        <div v-else class="block-container block-container--padded shopping-list__item" v-for="shoppingListItem in list" :key="shoppingListItem.ingredient.id">
            <div>
                <RouterLink :to="{ name: 'ingredients.show', params: { id: shoppingListItem.ingredientRef.slug } }">{{ localName(shoppingListItem.ingredientRef) }}</RouterLink>
                <br />
                <small>{{ shoppingListItem.ingredientRef.hierarchy.path_to_self ?? t("uncategorized") }} {{ $t('ui.quantity') }} {{ shoppingListItem.quantity }}</small>
                &middot;
                <ToggleIngredientShoppingCart
                    v-if="!shoppingListItem.saving"
                    :ingredient="shoppingListItem.ingredientRef"
                    :model-value="true"
                    @list-updated="removeItem(shoppingListItem.ingredient.id)"
                />
                <ul class="shopping-list__item__prices">
                    <li v-for="ingredientPrice in shoppingListItem.ingredientRef.prices" :key="ingredientPrice.price_category.id">
                        {{ ingredientPrice.price_category.name }}:
                        <strong>{{ unitHandler.formatPrice(ingredientPrice.price.price, ingredientPrice.price_category.currency) }}</strong> &middot; {{ ingredientPrice.amount
                        }}{{ ingredientPrice.units }}
                    </li>
                </ul>
            </div>
            <div class="shopping-list__quantity-actions">
                <button
                    type="button"
                    class="button button--input"
                    :aria-label="t('nativeUi.decrease', { name: localName(shoppingListItem.ingredientRef) })"
                    :disabled="shoppingListItem.saving || shoppingListItem.quantity <= 1"
                    @click="updateQuantity(shoppingListItem, shoppingListItem.quantity - 1)"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M5 11V13H19V11H5Z"></path></svg>
                </button>
                <input
                    type="number"
                    min="1"
                    step="1"
                    :value="shoppingListItem.quantity"
                    :aria-label="t('nativeUi.qty', { name: localName(shoppingListItem.ingredientRef) })"
                    :disabled="shoppingListItem.saving"
                    class="form-input"
                    @change="enterQuantity(shoppingListItem, $event)"
                />
                <button
                    type="button"
                    class="button button--input"
                    :aria-label="t('nativeUi.increase', { name: localName(shoppingListItem.ingredientRef) })"
                    :disabled="shoppingListItem.saving"
                    @click="updateQuantity(shoppingListItem, shoppingListItem.quantity + 1)"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M11 11V5H13V11H19V13H13V19H11V13H5V11H11Z"></path>
                    </svg>
                </button>
            </div>
        </div>
    </div>
</template>

<style scoped>
.shopping-list__quantity-actions {
    display: flex;
    gap: var(--gap-size-1);
    max-width: 170px;
    margin-left: auto;
}

.shopping-list__item {
    display: flex;
    flex-wrap: wrap;
    padding: 1rem;
}

.shopping-list__item a {
    font-size: 1.25em;
}

.shopping-list__item small {
    color: var(--clr-gray-600);

    .dark-theme & {
        color: var(--clr-gray-400);
    }
}

.shopping-list__item__prices {
    list-style: none;
    padding: 0;
    margin: 0;
}

.shopping-list__quantity-actions svg {
    width: 24px;
    height: 24px;
}
</style>
