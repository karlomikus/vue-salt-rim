<script setup lang="ts">
import { computed, ref } from "vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { readings, useReading, chapters, lessons, classics as profiles, type ClassicId } from "./reading";
import RecipeShelf from "@/components/Knowledge/RecipeShelf.vue";
import { useGlossary } from "./glossary";

const { t, name } = useBarLanguage();
const findTerms = useGlossary();
const query = ref("");
const done = useReading();
const next = computed(() => readings.value.find((r) => !done.value.includes(r.key)) ?? readings.value[0]!);
const key = computed(() => query.value.toLowerCase().trim());
const results = computed(() =>
    readings.value.filter(({ chapter, lesson }) =>
        [chapter.title, chapter.en, lesson.title, lesson.term, lesson.text, lesson.practice, ...lesson.examples].join(" ").toLowerCase().includes(key.value),
    ),
);
const skills = computed(() => Object.entries(lessons.value).filter(([, o]) => [o.name, o.en, o.definition, o.scope].join(" ").toLowerCase().includes(key.value)));
const lookup = computed(() => findTerms(query.value));
const completed = (id: string) => done.value.filter((k) => k.startsWith(id + "/")).length;
const picks = ["gin-tonic", "daiquiri", "manhattan", "ramos-fizz"];
const numeral = (n: number) => String(n).padStart(2, "0");
</script>
<template>
    <div class="bar-title">
        <div>
            <h1>{{ t("learn.academy") }}</h1>
        </div>
        <input type="search" v-model="query" :placeholder="t('school.search')" :aria-label="t('school.search')" />
    </div>
    <div v-if="key" class="matches stack">
        <RouterLink v-for="r in results" :key="r.key" :to="r.href">
            <span class="label">{{ r.chapter.title }}</span>
            <span>{{ r.lesson.title }}　↗</span>
        </RouterLink>
        <RouterLink v-for="[id, l] in skills" :key="id" :to="'/academy/technique/' + id">
            <span class="label">{{ t("learn.how") }}</span>
            <span>{{ l.name }}　↗</span>
        </RouterLink>
        <RouterLink v-if="lookup.length" :to="{ path: '/academy/glossary', query: { q: query } }">
            <span class="label">{{ t("school.glossary") }}</span>
            <span>{{ lookup[0]!.name }}　{{ t("school.hits", { n: lookup.length }) }} ↗</span>
        </RouterLink>
        <p class="callout" v-if="!results.length && !skills.length && !lookup.length">{{ t("learn.none") }}</p>
    </div>
    <template v-else>
        <div class="guide">
            <div class="track">
                <div class="spread">
                    <h2>{{ t("school.track") }}</h2>
                    <small
                        >{{ t("school.progress") }}　<b>{{ done.length }} / {{ readings.length }}</b></small
                    >
                </div>
                <progress :value="done.length" :max="readings.length" :aria-label="t('school.progress')"></progress>
                <nav :aria-label="t('school.chapterList')">
                    <RouterLink v-for="(c, i) in chapters" :key="c.id" :to="'/academy/chapter/' + c.id">
                        <span class="num">{{ numeral(i + 1) }}</span>
                        <b class="stretch">{{ c.title }}</b>
                        <small>{{ completed(c.id) }} / {{ c.lessons.length }}</small
                        ><span class="enter">↗</span>
                    </RouterLink>
                </nav>
            </div>
            <article class="featured stack">
                <RecipeShelf :ids="next.lesson.examples" :limit="next.lesson.examples.length" hide-empty>
                    <template #default="{ items: [d] }">
                        <RouterLink v-if="d" :to="{ name: 'cocktails.show', params: { id: d.slug } }" class="cover">
                            <img :src="d.images?.[0]?.url || '/no-cocktail.jpg'" :alt="name(d)" fetchpriority="high" />
                            <span>{{ name(d) }} ↗</span>
                        </RouterLink>
                    </template>
                </RecipeShelf>
                <div class="info stack">
                    <span class="label">{{ t("school.chapter", { id: next.number }) }}　/　{{ next.chapter.title }}</span>
                    <h2>{{ next.lesson.title }}</h2>
                    <p>{{ next.chapter.intro }}</p>
                    <div class="row">
                        <RouterLink class="cta" :to="next.href">{{ t(done.length ? "school.continue" : "school.start") }} →</RouterLink>
                        <RouterLink class="text-btn" to="/academy/technique">{{ t("learn.allSkills") }} · {{ Object.keys(lessons).length }} ↗</RouterLink>
                    </div>
                </div>
            </article>
        </div>
        <div class="block-title">
            <h2>{{ t("school.classic") }}</h2>
            <RouterLink to="/academy/classic">{{ t("school.cards") }} · {{ Object.keys(profiles).length }} ↗</RouterLink>
        </div>
        <RecipeShelf :ids="picks">
            <template #default="{ items }">
                <div class="practice-grid">
                    <RouterLink v-for="d in items" :key="d.id" :to="'/academy/classic/' + d.catalog_id">
                        <span class="level">{{ t("learn.d" + d.difficulty) }}</span>
                        <b>{{ name(d) }} ↗</b>
                        <small>{{ profiles[d.catalog_id as ClassicId].title }}</small>
                    </RouterLink>
                </div>
            </template>
        </RecipeShelf>
    </template>
</template>
<style scoped>
.guide {
    display: grid;
    grid-template-columns: minmax(0, 1.08fr) minmax(0, 1fr);
    gap: clamp(1rem, 4vw, 4.5rem);
    margin-top: 1.5rem;
    align-items: stretch;
}
.track {
    order: 2;
    padding-top: 0.3rem;
}
.track progress {
    appearance: none;
    display: block;
    width: 100%;
    height: 3px;
    background: var(--line);
    margin-top: 0.8rem;
    border: none;
    accent-color: var(--copper);
}
.track progress::-webkit-progress-bar {
    background: var(--line);
}
.track progress::-webkit-progress-value {
    background: var(--copper);
}
.track a {
    padding: 0.85rem 0.3rem;
    display: flex;
    gap: 0.85rem;
    align-items: baseline;
    border-bottom: 1px solid var(--line);
    color: var(--ink);
    text-decoration: none;
    transition: background 0.15s;
}
.track a:hover,
.matches a:hover {
    background: var(--tint);
}
.num {
    font: italic 1.1rem var(--font-heading);
    color: var(--copper);
    min-width: 23px;
}
.track a small {
    font-size: 0.83rem;
    font-variant-numeric: tabular-nums;
}
.track a .stretch small {
    font-size: 0.81rem;
    margin-left: 0.65rem;
}
.enter {
    color: var(--copper);
}
.featured {
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: 10px;
    overflow: hidden;
    display: flex;
    justify-content: center;
}
.featured .info {
    padding: clamp(0.9rem, 1.6vw, 1.65rem);
    gap: 0.6rem;
}
.info p {
    max-width: 38em;
}
.info .row {
    margin-top: 0.55rem;
    gap: 1rem;
}
.featured .cover {
    display: block;
    height: clamp(230px, 20.5vw, 386px);
    overflow: hidden;
    background: #211a15;
}
.featured img {
    height: 100%;
    width: 100%;
    object-fit: cover;
    object-position: 50% 55%;
    display: block;
    transition: transform 0.35s;
}
.cover span {
    position: absolute;
    right: 1.2rem;
    bottom: 1rem;
    background: #1d1611aa;
    color: #fff;
    padding: 0.28rem 0.68rem;
    border-radius: 3px;
    font-size: 0.86rem;
}
.cover:hover img {
    transform: scale(1.035);
}
.featured h2 {
    font-size: clamp(1.4rem, 2.1vw, 2.3rem);
}
.practice-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 1.2rem;
}
.practice-grid a {
    border-top: 1px solid var(--line);
    display: grid;
    justify-items: start;
    gap: 0.45rem;
    padding: 0.85rem 0;
    text-decoration: none;
    color: var(--ink);
}
.practice-grid a:hover {
    border-color: var(--copper);
    color: var(--copper);
}
.practice-grid b {
    font-size: 1.15rem;
}
.matches {
    max-width: 800px;
}
.matches a {
    display: flex;
    align-items: baseline;
    padding: 0.65rem 0.3rem;
    border-bottom: 1px solid var(--line);
    text-decoration: none;
    color: var(--ink);
    gap: 1.4rem;
}
.matches a .label {
    flex: 0 0 170px;
}
@media (max-width: 1130px) {
    .track a .stretch small {
        display: none;
    }
    .track a {
        padding: 0.85rem 0.2rem;
    }
}
@media (max-width: 800px) {
    .guide {
        display: flex;
        flex-direction: column;
        margin-top: 0.5rem;
    }
    .featured {
        gap: 0.1rem;
    }
    .featured .cover {
        height: 205px;
    }
    .practice-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .track a {
        padding: 0.72rem 0.2rem;
    }
    .matches a .label {
        flex-basis: 105px;
    }
}
</style>
