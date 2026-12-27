<script setup lang="ts">
import { computed } from "vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { bottle, dose } from "@/simulation/core/recipe";
import { tools, glassFor, glassOf } from "@/simulation/core/plan";
import RecipeShelf from "@/components/Knowledge/RecipeShelf.vue";
import DemoStage from "./DemoStage.vue";
import SourceList from "./SourceList.vue";
import { classics, type ClassicId } from "./reading";
const props = defineProps<{ id: ClassicId }>();
const { t, tech, itemName, name, qty } = useBarLanguage();
const intro = computed(() => classics.value[props.id]);
</script>
<template>
    <RecipeShelf :ids="[id]" :limit="1" :key="id">
        <template #default="{ items: [d] }">
            <template v-if="d">
                <div class="bar-title">
                    <div class="row">
                        <h1>{{ name(d) }}</h1>
                        <span class="level">{{ t("learn.d" + d.difficulty) }}</span>
                    </div>
                    <div class="row">
                        <RouterLink class="control" :to="{ name: 'cocktails.show', params: { id: d.slug } }">{{ t("learn.openRecipe") }} ↗</RouterLink>
                        <RouterLink class="cta" :to="{ name: 'studio', query: { mode: 'guide', recipe: d.id } }">{{ t("learn.practice") }} →</RouterLink>
                    </div>
                </div>
                <div class="lesson">
                    <article class="stack">
                        <div>
                            <h2>{{ intro.title }}</h2>
                        </div>
                        <p>{{ intro.why }}</p>
                        <div class="row">
                            <RouterLink v-for="key in d.techniques" :key="key" class="tag" :to="{ path: '/academy/technique/' + key, query: { from: d.catalog_id } }"
                                >{{ tech(key) }} ↗</RouterLink
                            >
                        </div>
                        <div class="sheet stack">
                            <h3>{{ t("school.draw") }}</h3>
                            <div class="diagram" aria-hidden="true">
                                <span
                                    v-for="p in d.ingredients"
                                    :key="p.sort"
                                    :style="{ flex: dose(p.ingredient.id, p.amount, p.units).ml, background: bottle(p.ingredient).color }"
                                ></span>
                            </div>
                            <RouterLink v-for="p in d.ingredients" :key="p.sort" class="quantity" :to="{ name: 'ingredients.show', params: { id: p.ingredient.slug } }">
                                <i :style="{ background: bottle(p.ingredient).color }"></i>
                                <span class="stretch"
                                    >{{ name(p.ingredient) }} <small v-if="p.optional">· {{ t("learn.optional") }}</small></span
                                >
                                <b class="tabular">{{ qty(p) }}</b>
                            </RouterLink>
                            <div class="line"></div>
                            <div class="row kit">
                                <RouterLink v-if="d.glass" :to="'/academy/gear/' + glassFor(d)">{{ itemName(glassOf(glassFor(d))) }}</RouterLink>
                                <RouterLink v-for="tool in tools.filter((a) => d!.tools.includes(a.en))" :key="tool.model" :to="'/academy/gear/' + tool.model">{{
                                    itemName(tool)
                                }}</RouterLink>
                            </div>
                        </div>
                    </article>
                    <div class="stack">
                        <DemoStage :recipe="d" />
                        <div class="callout stack-sm">
                            <h4>{{ t("school.change") }}</h4>
                            <p>{{ intro.experiment }}</p>
                            <RouterLink :to="{ name: 'lab', query: { recipe: d.id } }">{{ t("school.compare") }} →</RouterLink>
                        </div>
                    </div>
                </div>
            </template>
        </template>
    </RecipeShelf>
    <SourceList :refs="id === 'ramos-fizz' ? ['catalog', 'ramos', 'fdaEgg'] : ['catalog', 'iba']" />
</template>
<style scoped>
.lesson {
    display: grid;
    grid-template-columns: minmax(310px, 36%) minmax(0, 1fr);
    gap: clamp(1.2rem, 2.2vw, 2.4rem);
    align-items: start;
    margin-bottom: 1.1rem;
}
.lesson .sheet {
    gap: 0.48rem;
}
.lesson .kit {
    font-size: 0.86rem;
    column-gap: 0.9rem;
}
.diagram {
    display: flex;
    height: 0.7rem;
    border-radius: 0.2rem;
    overflow: hidden;
    gap: 2px;
    border: 1px solid var(--line);
    margin: 0.15rem 0 0.48rem;
}
.quantity {
    display: flex;
    align-items: baseline;
    gap: 0.6rem;
    font-size: 0.95rem;
    color: var(--ink);
    text-decoration: none;
}
.quantity:hover {
    color: var(--copper);
}
.quantity i {
    display: block;
    width: 0.65rem;
    height: 0.65rem;
    border-radius: 50%;
    border: 1px solid var(--line);
}
@media (max-width: 930px) {
    .lesson {
        grid-template-columns: minmax(0, 1fr);
    }
}
</style>
