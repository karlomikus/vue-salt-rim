<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import SaltRimCheckbox from "@/components/SaltRimCheckbox.vue";
import type { components } from "@/api/api";

type Suggestion = NonNullable<components["schemas"]["CocktailWorkshopAnalysis"]["suggested_ingredients"]>[number];

const { t } = useI18n();

const props = defineProps<{
    suggestions: Suggestion[];
    isLoading: boolean;
}>();

const onlyBarShelf = defineModel<boolean>("onlyBarShelf", { default: false });

const emit = defineEmits<{
    add: [suggestion: Suggestion];
}>();

const grouped = computed(() => {
    const groups = new Map<string, Suggestion[]>();

    for (const suggestion of props.suggestions) {
        const key = suggestion.root_category_name ?? t("workshop.suggestions-other");

        if (!groups.has(key)) {
            groups.set(key, []);
        }

        groups.get(key)?.push(suggestion);
    }

    return [...groups.entries()].map(([name, items]) => ({ name, items }));
});

function addLabel(suggestion: Suggestion): string {
    if (suggestion.typical_amount != null) {
        return `${t("workshop.add-suggestion")} (${suggestion.typical_amount} ${suggestion.typical_units ?? ""})`;
    }

    return t("workshop.add-suggestion");
}
</script>

<template>
    <div class="workshop-suggestions">
        <div class="workshop-suggestions__toolbar">
            <SaltRimCheckbox v-model="onlyBarShelf" :label="t('workshop.only-bar-shelf')" :description="null" />
        </div>
        <p v-if="!isLoading && suggestions.length === 0" class="workshop-suggestions__empty">{{ t("workshop.suggestions-empty") }}</p>
        <div v-for="group in grouped" :key="group.name" class="workshop-suggestions__group">
            <h4 class="workshop-suggestions__group__title">{{ group.name }}</h4>
            <div v-for="suggestion in group.items" :key="suggestion.ingredient_id" class="workshop-suggestions__item">
                <div class="workshop-suggestions__item__info">
                    <span>{{ suggestion.name }}</span>
                    <small v-if="suggestion.in_bar_shelf">{{ t("shelf.title") }}</small>
                </div>
                <button type="button" class="button button--outline" @click="emit('add', suggestion)">{{ addLabel(suggestion) }}</button>
            </div>
        </div>
    </div>
</template>

<style scoped>
.workshop-suggestions__toolbar {
    margin-bottom: 8px;
}

.workshop-suggestions__empty {
    color: var(--color-text-muted, #888);
    font-size: 0.9rem;
}

.workshop-suggestions__group {
    margin-bottom: 12px;

    & .workshop-suggestions__group__title {
        margin: 0 0 4px 0;
        font-size: 0.85rem;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        color: var(--color-text-muted, #888);
    }
}

.workshop-suggestions__item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 0;
    border-bottom: 1px solid rgba(127, 127, 127, 0.15);

    & .workshop-suggestions__item__info small {
        display: block;
        color: var(--color-text-muted, #888);
    }

    & .button {
        white-space: nowrap;
        font-size: 0.8rem;
        padding: 4px 10px;
    }
}
</style>
