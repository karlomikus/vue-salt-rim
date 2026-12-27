<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const sections = [
    { path: "/academy", label: "school.base" },
    { path: "/academy/technique", label: "school.skill" },
    { path: "/academy/classic", label: "school.classic" },
    { path: "/academy/topic", label: "school.by" },
    { path: "/academy/glossary", label: "school.glossary" },
    { path: "/academy/gear", label: "learn.equipment" },
    { path: "/academy/studio", label: "learn.studio" },
    { path: "/academy/lab", label: "learn.lab" },
];
const active = computed(() => sections.slice(1).find(({ path }) => route.path === path || route.path.startsWith(path + "/")) ?? sections[0]!);
</script>
<template>
    <nav class="school-nav" :class="{ 'school-nav--wide': route.name === 'studio' }" :aria-label="t('learn.academy')">
        <RouterLink v-for="section in sections" :key="section.path" :to="section.path" :class="{ active: section === active }">
            {{ t(section.label) }}
        </RouterLink>
        <select class="form-select" :aria-label="t('learn.academy')" :value="route.path === active.path ? active.path : ''" @change="router.push(($event.target as HTMLSelectElement).value)">
            <option v-if="route.path !== active.path" disabled value="">{{ t("learn.academy") }}</option>
            <option v-for="section in sections" :key="section.path" :value="section.path">{{ t(section.label) }}</option>
        </select>
    </nav>
    <RouterView />
</template>
<style scoped>
.school-nav {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0 clamp(1rem, 1.8vw, 2rem);
    width: calc(100% - 3rem);
    max-width: var(--site-width);
    margin: 0 auto 1.2rem;
    border-bottom: 1px solid var(--line);
}
.school-nav--wide {
    width: calc(100% - 2.4rem);
    max-width: 1900px;
    margin-bottom: .55rem;
}
.school-nav a {
    padding: .55rem 0 .85rem;
    text-decoration: none;
    color: var(--muted);
    font-weight: 500;
}
.school-nav a:hover,
.school-nav .active {
    color: var(--ink);
    box-shadow: inset 0 -2px var(--copper);
}
.school-nav .form-select {
    display: none;
}
@media (max-width: 750px) {
    .school-nav {
        border: none;
        width: calc(100% - 1.5rem);
        margin: .75rem auto .25rem;
    }
    .school-nav a {
        display: none;
    }
    .school-nav .form-select {
        display: block;
        width: 100%;
    }
}
</style>
