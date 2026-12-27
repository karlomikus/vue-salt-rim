<script setup lang="ts">
import { computed, shallowRef } from "vue";
import { useRoute } from "vue-router";
import { thumbnail } from "@/composables/thumbnail";
import { useBarLanguage, type Technique } from "@/composables/useBarLanguage";
import { tools } from "@/simulation/core/plan";
import type { Formula } from "@/simulation/core/recipe";
import { lessons } from "./reading";
import RecipeShelf from "@/components/Knowledge/RecipeShelf.vue";
import SourceList from "./SourceList.vue";
import DemoStage from "./DemoStage.vue";
const props = defineProps<{ skill: Technique }>();
const { t, itemName, name } = useBarLanguage();
const current = computed(() => lessons.value[props.skill]);
const route = useRoute();
const examples = shallowRef<Formula[]>([]);
const ids = computed(() => {
    const from = route.query.from;
    const list = current.value.examples;
    return typeof from === "string" && /^[a-z0-9_-]+$/.test(from) && !list.includes(from) ? [...list, from] : list;
});
const selected = computed(() => examples.value.find((d) => d.catalog_id === (route.query.example ?? route.query.from)) ?? examples.value[0]);
const kit = computed(() => tools.filter((g) => current.value.tools.includes(g.model)));
const sources = computed(() => [
    "catalog",
    "equipment",
    ...((
        {
            dryShake: ["dryShake", "fdaEgg"],
            reverseDryShake: ["dryShake", "ramos", "fdaEgg"],
            foam: ["fdaEgg", "dryShake"],
            muddle: ["muddle"],
            doubleStrain: ["doubleStrain"],
            stir: ["stir"],
            strain: ["doubleStrain"],
            prep: ["fdaProduce"],
        } as Partial<Record<Technique, string[]>>
    )[props.skill] ?? []),
]);
</script>
<template>
    <div class="bar-title">
        <div>
            <h1>{{ current.name }}</h1>
            <p>{{ current.definition }}</p>
        </div>
        <select :aria-label="t('school.selectTechnique')" :value="skill" @change="$router.push('/academy/technique/' + ($event.target as HTMLSelectElement).value)">
            <option v-for="(option, k) in lessons" :key="k" :value="k">{{ option.name }}</option>
        </select>
    </div>
    <div class="technique">
        <article class="stack sheet">
            <div>
                <h3>{{ t("school.essentials") }}</h3>
                <p>{{ current.principle }}</p>
            </div>
            <div>
                <h3>{{ t("school.when") }}</h3>
                <p>{{ current.scope }}</p>
            </div>
            <div class="row">
                <RouterLink v-for="tool in kit" :key="tool.model" class="tag" :to="'/academy/gear/' + tool.model">{{ itemName(tool) }} ↗</RouterLink>
            </div>
            <div>
                <h3>{{ t("school.sequence") }}</h3>
                <ol>
                    <li v-for="line in current.steps" :key="line">{{ line }}</li>
                </ol>
            </div>
            <p>
                <b class="warn">{{ t("school.mistake") }}</b
                >　{{ current.error }}
            </p>
            <div class="callout">{{ current.caution }}</div>
        </article>
        <RecipeShelf :ids="ids" :limit="ids.length" :filters="{ technique: skill }" :key="skill" @loaded="examples = $event">
            <template #default>
                <div v-if="selected" class="stack-sm">
                    <div v-if="examples.length > 1" class="examples row" role="group" :aria-label="t('school.related')">
                        <span class="label">{{ t("school.related") }}</span>
                        <button
                            v-for="d in examples"
                            type="button"
                            class="control"
                            :key="d.id"
                            :aria-pressed="d.id === selected.id"
                            :data-catalog="d.catalog_id"
                            @click="$router.replace({ query: { ...route.query, example: d.catalog_id } })"
                        >
                            <img :src="thumbnail(d.images?.[0])" alt="" />
                            {{ name(d) }}
                        </button>
                    </div>
                    <DemoStage :key="selected.id" :recipe="selected" :skill="skill" />
                    <div class="row">
                        <RouterLink class="cta" :to="{ name: 'studio', query: { mode: 'guide', recipe: selected.id } }">{{ t("learn.practice") }} →</RouterLink>
                        <RouterLink class="control" :to="{ name: 'cocktails.show', params: { id: selected.slug } }">{{ t("learn.openRecipe") }}</RouterLink>
                        <RouterLink class="text-btn" :to="{ name: 'cocktails', query: { 'filter[technique]': skill } }">{{ t("learn.browseMore") }} ↗</RouterLink>
                    </div>
                </div>
            </template>
            <template #empty
                ><p class="callout">{{ t("learn.official") }}</p>
                <RouterLink class="cta" :to="{ name: 'studio', query: { tool: kit[0]?.model } }">{{ t("learn.try") }} →</RouterLink></template
            >
        </RecipeShelf>
    </div>
    <SourceList :refs="sources" />
</template>
<style scoped>
.technique {
    display: grid;
    grid-template-columns: minmax(335px, 39%) minmax(0, 1fr);
    gap: 1.25rem;
    align-items: start;
}
.technique article {
    font-size: 0.97rem;
    gap: 0.95rem;
    padding: clamp(0.85rem, 1.65vw, 1.7rem);
}
.technique h3 {
    color: var(--copper);
    margin: 0 0 0.35rem;
    font-size: 1rem;
}
.examples {
    gap: 0.45rem;
}
.examples button {
    padding: 0.2rem 0.65rem 0.2rem 0.2rem;
    gap: 0.5rem;
    font-size: 0.88rem;
}
.examples button[aria-pressed="true"] {
    color: var(--copper);
    border-color: var(--copper);
    background: var(--tint);
}
.examples img {
    width: 2rem;
    height: 2rem;
    object-fit: cover;
    border-radius: 3px;
}
.technique ol {
    margin: 0;
    padding: 0;
    counter-reset: sequence;
    display: grid;
    gap: 0.42rem;
}
.technique li {
    display: flex;
    gap: 0.85rem;
    align-items: baseline;
    line-height: 1.68;
    counter-increment: sequence;
}
.technique li::before {
    content: counter(sequence, decimal-leading-zero);
    color: var(--copper);
    font: 600 0.88rem var(--font-primary);
}
.bar-title p {
    margin-top: 0.48rem;
    color: var(--muted);
}
.bar-title h1 small {
    font: italic 1.18rem var(--font-heading);
    letter-spacing: 0;
}
@media (max-width: 950px) {
    .technique {
        display: flex;
        flex-direction: column-reverse;
    }
    .technique > * {
        width: 100%;
    }
}
</style>
