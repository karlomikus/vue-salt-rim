<script setup lang="ts">
import { useI18n } from "vue-i18n";
import FilterSelect from "@/components/FilterSelect.vue";
import { useCatalogFilters } from "@/composables/cocktail/useCatalogFilters";

defineProps<{ available?: Record<string, Set<string>> }>();
const { t } = useI18n({ useScope: "global" });
const facets = useCatalogFilters();
const filters = defineModel<Record<string, string>>({ required: true });

// Keep the most recently chosen subject last for the linked lesson.
function change(field: string, value: string) {
    const next = { ...filters.value };
    delete next[field];
    if (value) next[field] = value;
    filters.value = next;
}
</script>

<template>
    <div class="recipe-filters" role="group" :aria-label="t('learn.filter')">
        <FilterSelect
            v-for="facet in facets.filter((f) => f.id !== 'simulation')"
            :key="facet.id"
            :data-field="facet.id"
            :label="facet.title"
            :model-value="filters[facet.id] ?? ''"
            @update:model-value="change(facet.id, $event)"
        >
            <option v-for="item in facet.items.filter((i) => !available || available[facet.id]?.has(i.value))" :key="item.value" :value="item.value">{{ item.name }}</option>
        </FilterSelect>
    </div>
</template>

<style scoped>
.recipe-filters {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 0.6rem;
    margin-bottom: 1.2rem;
}
@media (max-width: 940px) {
    .recipe-filters {
        grid-template-columns: repeat(3, minmax(0, 1fr));
    }
}
@media (max-width: 590px) {
    .recipe-filters {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.45rem;
    }
}
</style>
