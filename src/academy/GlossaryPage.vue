<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { useGlossary, groups, type Group } from "./glossary";
import FilterSelect from "@/components/FilterSelect.vue";
import SourceList from "./SourceList.vue";

const { t } = useBarLanguage();
const findTerms = useGlossary();
const query = ref(String(useRoute().query.q ?? ""));
const group = ref<Group | "">("");
const results = computed(() => findTerms(query.value, group.value || undefined));
</script>
<template>
    <div class="bar-title">
        <div>
            <h1>{{ t("school.glossary") }}</h1>
        </div>
        <input type="search" v-model="query" :placeholder="t('school.termSearch')" :aria-label="t('school.termSearch')" />
    </div>
    <div class="spread">
        <FilterSelect v-model="group" :label="t('category.title')" data-field="group">
            <option v-for="(title, k) in groups" :key="k" :value="k">{{ t(title) }}</option>
        </FilterSelect>
        <span role="status" class="minor tabular">{{ t("school.hits", { n: results.length }) }}</span>
    </div>
    <div class="dictionary">
        <RouterLink v-for="word in results" :key="word.group + word.en" :to="word.to">
            <b>{{ word.name }}</b>
            <p>{{ word.summary || t(word.group === "units" ? "school.learnUnit" : "school.discoverFlavor") }}</p>
            <span class="label">{{ t(groups[word.group]) }} ↗</span>
        </RouterLink>
    </div>
    <p class="callout" v-if="!results.length">{{ t("learn.none") }}</p>
    <small v-if="results.some((row) => row.group === 'units')">{{ t("school.unitContext") }}</small>
    <SourceList :refs="['terminology', 'catalog', 'equipment', 'units']" />
</template>
<style scoped>
.filter-select {
    width: 13rem;
}
.dictionary {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    column-gap: 2.5rem;
    margin: 1.25rem 0;
}
.dictionary a {
    display: grid;
    grid-template-columns: minmax(8rem, 35%) 1fr auto;
    gap: 1rem;
    align-items: center;
    color: var(--ink);
    text-decoration: none;
    line-height: 1.6;
    border-top: 1px solid var(--line);
    padding: 1rem 0.3rem;
}
.dictionary a:hover {
    background: var(--tint);
}
.dictionary b {
    font-size: 1.1rem;
}
.dictionary p {
    font-size: 0.93rem;
    color: var(--muted);
}
.dictionary .label {
    font-size: 0.8rem;
}
@media (max-width: 1190px) {
    .dictionary {
        grid-template-columns: 1fr;
    }
    .dictionary a {
        grid-template-columns: minmax(10rem, 29%) 1fr auto;
    }
}
@media (max-width: 650px) {
    .dictionary a {
        grid-template-columns: 1fr auto;
        gap: 0.5rem;
    }
    .dictionary p {
        grid-column: 1/-1;
        grid-row: 2;
    }
    .dictionary .label {
        grid-column: 2;
        grid-row: 1;
    }
}
</style>
