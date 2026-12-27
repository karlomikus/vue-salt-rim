<script setup lang="ts">
import { thumbnail } from "@/composables/thumbnail";
import { computed, ref, shallowRef, watch } from "vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import api from "@/api/BarAssistantClient";
import type { components } from "@/api/api";
import { readings, useReading, type Reading } from "./reading";
import RecipeShelf from "@/components/Knowledge/RecipeShelf.vue";
import SourceList from "./SourceList.vue";
import DilutionLesson from "./DilutionLesson.vue";

const props = defineProps<{ reading: Reading }>();
const { t, name, tech, flavor } = useBarLanguage();
const chapter = computed(() => props.reading.chapter);
const lesson = computed(() => props.reading.lesson);
const contents = computed(() => readings.value.filter((row) => row.chapter.id === chapter.value.id));
const place = computed(() => readings.value.findIndex((row) => row.key === props.reading.key));
const selected = ref<number>();
const correct = computed(() => selected.value === lesson.value.answer);
const complete = useReading();
const ingredient = shallowRef<components["schemas"]["Ingredient"]>();
const error = ref("");

function highlights(techniques: string[]) {
    const principal = techniques.filter((id) => !["chill", "measure", "ice", "garnish"].includes(id));
    return (principal.length ? principal : techniques).slice(0, 3).map(tech).join(" · ");
}

async function getIngredient() {
    const term = lesson.value.term;
    ingredient.value = undefined;
    error.value = "";
    try {
        const data = (await api.getIngredients({ "filter[catalog_id]": term, per_page: 1, include: "images" }))!.data!;
        if (lesson.value.term === term) ingredient.value = data[0];
    } catch (e) {
        if (lesson.value.term === term) error.value = (e as Error).message;
    }
}
function answer(i: number) {
    selected.value = i;
    const key = props.reading.key;
    if (correct.value && !complete.value.includes(key)) complete.value.push(key);
}
watch(
    () => props.reading.key,
    () => {
        selected.value = undefined;
        void getIngredient();
    },
    { immediate: true },
);
</script>
<template>
    <div class="reading">
        <aside class="stack">
            <div>
                <RouterLink class="label" to="/academy">← {{ t("school.chapterList") }}</RouterLink>
                <h2>{{ chapter.title }}</h2>
            </div>
            <nav class="scroll" :aria-label="t('school.note')">
                <RouterLink v-for="item in contents" :key="item.key" :to="item.href" :aria-current="item.key === reading.key ? 'page' : undefined">
                    <span>{{ complete.includes(item.key) ? "✓" : String(item.index + 1).padStart(2, "0") }}</span
                    >{{ item.lesson.title }}
                </RouterLink>
            </nav>
            <div class="stack-sm goals">
                <h4>{{ t("school.learn") }}</h4>
                <p class="minor">{{ chapter.goal }}</p>
                <div class="row">
                    <RouterLink v-for="key in chapter.skills" :key="key" class="tag" :to="'/academy/technique/' + key">{{ tech(key) }} ↗</RouterLink>
                </div>
            </div>
        </aside>
        <article class="stack">
            <div>
                <span class="label">{{ t("school.chapter", { id: reading.number }) }}　/　{{ reading.index + 1 }} · {{ chapter.lessons.length }}</span>
                <h1>{{ lesson.title }}</h1>
            </div>
            <p class="prose">{{ lesson.text }}</p>
            <div class="callout">
                <b>{{ t("school.exercise") }}</b
                >　{{ lesson.practice }}
            </div>
            <DilutionLesson v-if="chapter.id === 'measure' || chapter.id === 'ice'" />
            <div class="row" v-if="ingredient">
                <RouterLink class="ingredient" :to="{ name: 'ingredients.show', params: { id: ingredient.slug } }">
                    <img v-if="ingredient.images?.[0]" :src="thumbnail(ingredient.images[0])" alt="" />
                    <span
                        ><small>{{ t("school.terms") }}</small
                        ><b>{{ name(ingredient) }} ↗</b></span
                    >
                </RouterLink>
                <span v-if="ingredient.zh?.flavor" class="minor">{{ ingredient.zh.flavor.map(flavor).join(" · ") }}</span>
            </div>
            <div role="alert" v-else-if="error" class="minor">
                {{ error }} <button type="button" class="text-btn" @click="getIngredient">{{ t("learn.retry") }}</button>
            </div>
            <RecipeShelf :ids="lesson.examples" :limit="lesson.examples.length">
                <template #default="{ items }">
                    <div class="reading-list">
                        <div class="practice" v-for="d in items" :key="d.id">
                            <RouterLink :to="{ name: 'cocktails.show', params: { id: d.slug } }">
                                <img :src="thumbnail(d.images?.[0])" :alt="name(d)" />
                            </RouterLink>
                            <div class="stack-sm">
                                <RouterLink :to="{ name: 'cocktails.show', params: { id: d.slug } }"
                                    ><b>{{ name(d) }} ↗</b></RouterLink
                                >
                                <small>{{ highlights(d.techniques) }}</small>
                                <div class="row">
                                    <RouterLink class="control" :to="{ name: 'studio', query: { mode: 'guide', recipe: d.id } }">{{ t("learn.practice") }}</RouterLink>
                                    <RouterLink class="text-btn" :to="{ name: 'lab', query: { recipe: d.id } }">{{ t("learn.lab") }} →</RouterLink>
                                </div>
                            </div>
                        </div>
                    </div>
                </template>
            </RecipeShelf>
            <div class="quiz sheet stack">
                <h3>
                    <span class="label">{{ t("school.check") }}</span
                    >　{{ lesson.question }}
                </h3>
                <div class="row" role="group" :aria-label="lesson.question">
                    <button
                        type="button"
                        v-for="(choice, i) in lesson.options"
                        :key="i"
                        class="control"
                        :class="{ wrong: !correct && i === selected }"
                        :aria-pressed="i === selected"
                        @click="answer(i)"
                    >
                        {{ choice }}
                    </button>
                </div>
                <p aria-live="polite" v-if="selected != null" :class="correct ? 'correct' : 'warn'">{{ t(correct ? "school.correct" : "school.incorrect") }}</p>
            </div>
            <div class="spread">
                <RouterLink v-if="place > 0" class="text-btn" :to="readings[place - 1]!.href">← {{ t("school.previous") }}</RouterLink>
                <RouterLink v-if="readings[place + 1]" class="cta" :to="readings[place + 1]!.href">{{ t("school.next") }} · {{ readings[place + 1]!.lesson.title }} →</RouterLink>
                <RouterLink v-else class="cta" to="/academy/technique">{{ t("learn.allSkills") }} →</RouterLink>
            </div>
            <SourceList :refs="chapter.sources" />
        </article>
    </div>
</template>
<style scoped>
.reading {
    display: grid;
    grid-template-columns: minmax(200px, 25%) minmax(0, 875px);
    gap: clamp(2rem, 5vw, 5.6rem);
    max-width: 1320px;
    margin: 1.6rem auto 0;
    justify-content: center;
}
.reading aside {
    padding-right: clamp(0.5rem, 1.7vw, 2rem);
    border-right: 1px solid var(--line);
}
aside h2 {
    margin-top: 0.8rem;
}
aside .label {
    text-decoration: none;
}
aside nav {
    display: grid;
    margin: 1rem 0 0.55rem;
}
aside nav a {
    display: flex;
    align-items: baseline;
    gap: 0.72rem;
    text-decoration: none;
    padding: 0.68rem 0.7rem;
    border-radius: 5px;
    font-size: 0.94rem;
    color: var(--ink);
}
aside nav a span {
    font-size: 0.82rem;
    font-variant-numeric: tabular-nums;
    color: var(--muted);
}
aside nav a:hover,
aside nav a[aria-current="page"] {
    background: var(--tint);
    color: var(--copper);
}
.reading article {
    gap: 1.25rem;
}
.reading h1 {
    font-size: clamp(1.55rem, 2.85vw, 2.55rem);
    margin-top: 0.45rem;
}
.reading .prose {
    font-size: clamp(1.03rem, 1.28vw, 1.18rem);
    line-height: 2.05;
}
.reading .callout {
    font-size: 1rem;
    line-height: 1.8;
}
.ingredient {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    text-decoration: none;
}
.ingredient b {
    display: block;
}
.ingredient img {
    height: 58px;
    width: 58px;
    object-fit: contain;
    border-radius: 5px;
    background: #fff;
}
.reading-list {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(322px, 100%), 1fr));
    gap: 1rem;
}
.practice {
    display: flex;
    align-items: center;
    gap: 1.1rem;
}
.practice img {
    width: clamp(90px, 9vw, 133px);
    height: 140px;
    object-fit: cover;
    border-radius: 6px;
    display: block;
}
.practice a {
    text-decoration: none;
}
.practice .control,
.practice .text-btn {
    font-size: 0.83rem;
    padding: 0.22rem 0.44rem;
}
.quiz .wrong {
    border-color: var(--warn);
    color: var(--warn);
}
.correct {
    color: var(--sage);
}
@media (max-width: 850px) {
    .reading {
        display: flex;
        flex-direction: column;
        margin-top: 1rem;
        gap: 1.35rem;
    }
    .reading aside {
        border: 0;
        padding: 0;
        gap: 0.5rem;
    }
    .reading aside h2,
    .reading aside small,
    .goals {
        display: none;
    }
    .reading nav {
        display: flex;
        margin: 0;
        white-space: nowrap;
        overflow: auto;
    }
    .reading article {
        gap: 1rem;
    }
}
</style>
