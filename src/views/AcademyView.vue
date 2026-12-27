<script setup lang="ts">
import { computed, ref } from "vue";
import { useRoute } from "vue-router";
import { useBarLanguage, type Technique } from "@/composables/useBarLanguage";
import SkillLesson from "@/academy/SkillLesson.vue";
import ClassicLesson from "@/academy/ClassicLesson.vue";
import ClassicsIndex from "@/academy/ClassicsIndex.vue";
import TopicBrowser from "@/academy/TopicBrowser.vue";
import ReadingPage from "@/academy/ReadingPage.vue";
import AcademyHome from "@/academy/AcademyHome.vue";
import GlossaryPage from "@/academy/GlossaryPage.vue";
import { readings, lessons } from "@/academy/reading";
import profiles from "@/academy/classics.json";
const route = useRoute();
const { t } = useBarLanguage();
const query = ref("");
const topic = computed(() => String(route.params.topic ?? ""));
const unit = computed(() => String(route.params.unit ?? ""));
const skill = computed(() => (unit.value === "technique" && Object.hasOwn(lessons.value, topic.value) ? (topic.value as Technique) : undefined));
const profile = computed(() => (unit.value === "classic" && Object.hasOwn(profiles, topic.value) ? (topic.value as keyof typeof profiles) : undefined));
const reading = computed(() => (unit.value === "chapter" ? readings.value.find((r) => r.key === topic.value + "/" + String(route.query.lesson || 1)) : undefined));
const skills = computed(() => Object.entries(lessons.value).filter(([, x]) => [x.name, x.en, x.scope, x.definition].join(" ").toLowerCase().includes(query.value.toLowerCase().trim())));
</script>
<template>
    <main class="expand school-page academy">
        <SkillLesson v-if="skill" :skill="skill" />
        <ReadingPage v-else-if="reading" :reading="reading" />
        <ClassicLesson v-else-if="profile" :id="profile" />
        <ClassicsIndex v-else-if="unit === 'classic'" />
        <TopicBrowser v-else-if="unit === 'topic'" />
        <GlossaryPage v-else-if="unit === 'glossary'" />
        <AcademyHome v-else-if="unit !== 'technique'" />
        <template v-else>
            <div class="bar-title">
                <h1>{{ t("learn.techniques") }}</h1>
                <input v-model="query" type="search" :placeholder="t('school.search')" :aria-label="t('school.search')" />
            </div>
            <div class="lessons">
                <RouterLink v-for="[key, l] in skills" :key="key" :to="'/academy/technique/' + key">
                    <h2>{{ l.name }} <span>↗</span></h2>
                    <p class="minor">{{ l.definition }}</p>
                </RouterLink>
            </div>
            <p v-if="!skills.length">{{ t("learn.none") }}</p>
        </template>
    </main>
</template>
<style scoped>
.lessons {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 285px), 1fr));
    column-gap: 2rem;
    row-gap: 1.3rem;
}
.lessons a {
    text-decoration: none;
    padding: 1.25rem 0;
    border-top: 1px solid var(--line);
    color: var(--ink);
}
.lessons a:hover {
    border-top-color: var(--copper);
}
.lessons h2 {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin: 0.28rem 0;
}
.lessons a span {
    font: 400 1.2rem var(--font-primary);
    color: var(--copper);
}
.lessons p {
    font-size: 0.93rem;
}
@media (max-width: 760px) {
    .lessons {
        row-gap: 0.5rem;
    }
}
</style>
