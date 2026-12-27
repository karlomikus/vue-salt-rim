<script setup lang="ts">
import { computed, ref, shallowRef, defineAsyncComponent, onMounted, watchPostEffect } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { glassModels, tools } from "@/simulation/core/plan";
import type { Glass } from "@/simulation/core/recipe";
import api from "@/api/BarAssistantClient";
import RecipeShelf from "@/components/Knowledge/RecipeShelf.vue";
import lessons from "@catalog/techniques.json";
const ModelViewer = defineAsyncComponent(() => import("@/simulation/rendering/ModelViewer.vue"));
const { t, gearCopy, itemName, tech } = useBarLanguage();
const route = useRoute(),
    router = useRouter();
const all = [...glassModels, ...tools];
const entries = shallowRef<Glass[]>([]);
const q = ref("");
const error = ref("");
const selected = computed(() => all.find((g) => g.model === route.params.id) ?? glassModels[0]!);
const copy = computed(() => gearCopy(selected.value.en));
const isGlass = computed(() => "capacity" in selected.value);
const container = ref<HTMLElement>();
const query = computed(() => q.value.trim().toLowerCase());
const list = computed(() => (query.value ? all.filter((i) => [i.name, itemName(i), i.en].join(" ").toLowerCase().includes(query.value)) : isGlass.value ? glassModels : tools));
const sequence = computed(() => (query.value ? list.value : all));
const glass = computed(() => entries.value.find((o) => o.name === selected.value.en));
const filter = computed((): Record<string, string | number> | undefined => {
    if (!isGlass.value) return { tool: selected.value.en };
    return glass.value ? { glass_id: glass.value.id } : undefined;
});
const examples = computed(() => [...new Set(selected.value.techniques.flatMap((s) => lessons[s as keyof typeof lessons].examples))].slice(0, 4));
const index = computed(() => sequence.value.indexOf(selected.value));
function walk(dir: number) {
    const n = sequence.value.length;
    const target = index.value < 0 ? (dir > 0 ? 0 : n - 1) : (index.value + dir + n) % n;
    select(sequence.value[target]!.model);
}
const canWalk = computed(() => sequence.value.length > 0 && (index.value < 0 || sequence.value.length > 1));
const loading = ref(true);
function select(id: string) {
    void router.push({ name: "gear", params: { id } });
}
function showGroup(glasses: boolean) {
    q.value = "";
    if (glasses !== isGlass.value) select((glasses ? glassModels : tools)[0]!.model);
}
watchPostEffect(() => {
    const el = container.value;
    const active = el?.querySelector<HTMLElement>(`a[href="/academy/gear/${selected.value.model}"]`);
    if (!el || !active) return;
    if (active.offsetTop < el.scrollTop || active.offsetTop + active.offsetHeight > el.scrollTop + el.clientHeight) {
        el.scrollTop = active.offsetTop - (el.clientHeight - active.offsetHeight) / 2;
    }
});
async function init() {
    try {
        error.value = "";
        entries.value = (await api.getGlasses())!.data;
    } catch (e) {
        error.value = (e as Error).message;
    } finally {
        loading.value = false;
    }
}
onMounted(init);
</script>
<template>
    <main class="school-page expand gear-page">
        <div class="bar-title">
            <div>
                <h1>{{ t("learn.equipment") }}</h1>
            </div>
            <RouterLink class="control" to="/academy">{{ t("learn.academy") }} ↗</RouterLink>
        </div>
        <section class="gear-assortment">
            <div class="sheet stack selector">
                <div class="segment">
                    <button type="button" :aria-pressed="isGlass" @click="showGroup(true)">{{ t("learn.glasses") }} · {{ glassModels.length }}</button>
                    <button type="button" :aria-pressed="!isGlass" @click="showGroup(false)">{{ t("learn.tools") }} · {{ tools.length }}</button>
                </div>
                <input type="search" v-model="q" :placeholder="t('learn.findGear')" :aria-label="t('learn.findGear')" />
                <div ref="container" class="scroll gear-links">
                    <RouterLink
                        v-for="entry in list"
                        :key="entry.model"
                        :to="{ name: 'gear', params: { id: entry.model } }"
                        :aria-current="selected.model === entry.model ? 'page' : undefined"
                    >
                        <span
                            >{{ itemName(entry) }}</span
                        ><span v-if="'capacity' in entry">{{ entry.capacity }} ml</span>
                    </RouterLink>
                    <p v-if="!list.length">{{ t("learn.none") }}</p>
                </div>
            </div>
            <div class="display-case">
                <ModelViewer :model="selected.model" />
            </div>
            <article class="sheet stack">
                <div class="spread">
                    <span class="label">{{ index < 0 ? "—" : String(index + 1).padStart(2, "0") }} / {{ sequence.length }}</span>
                    <div class="row">
                        <button type="button" class="text-btn" :disabled="!canWalk" :aria-label="t('learn.prevGear')" @click="walk(-1)">←</button>
                        <button type="button" class="text-btn" :disabled="!canWalk" :aria-label="t('learn.nextGear')" @click="walk(1)">→</button>
                    </div>
                </div>
                <div>
                    <h2>{{ itemName(selected) }}</h2>
                </div>
                <div class="row" v-if="'capacity' in selected">
                    <span class="level">{{ t("learn.gearRange") }} · {{ selected.range }} ml</span>
                    <small>{{ t("learn.gearVolume") }} {{ selected.capacity }} ml</small>
                </div>
                <div>
                    <h4>{{ t("learn.gearStructure") }}</h4>
                    <p>{{ copy.description }}</p>
                </div>
                <div>
                    <h4>{{ t("learn.gearUse") }}</h4>
                    <p>{{ copy.usage }}</p>
                </div>
                <div class="callout">
                    <strong>{{ t("learn.gearError") }}</strong> {{ copy.caution }}
                </div>
                <div class="row">
                    <RouterLink v-for="key in selected.techniques" :key="key" class="tag" :to="'/academy/technique/' + key">{{ tech(key) }} ↗</RouterLink>
                </div>
                <RouterLink class="cta" :to="{ name: 'studio', query: { [isGlass ? 'glass' : 'tool']: selected.model } }">{{ t("learn.simThis") }} →</RouterLink>
            </article>
        </section>
        <div v-if="error" role="alert">
            {{ error }}<button type="button" class="text-btn" @click="init">{{ t("learn.retry") }}</button>
        </div>
        <section v-else-if="!loading">
            <div class="block-title">
                <h2>{{ t(isGlass ? "learn.forGlass" : "learn.forUtensil") }}</h2>
                <RouterLink v-if="filter" :to="{ name: 'cocktails', query: isGlass ? { 'filter[glass_id]': glass?.id } : { 'filter[tool]': selected.en } }"
                    >{{ t("learn.browseMore") }} ↗</RouterLink
                >
            </div>
            <RecipeShelf v-if="filter" :key="selected.model" :filters="filter" :limit="4" sort="difficulty">
                <template #empty
                    ><p class="minor">{{ t("learn.noRecipe") }} {{ t("learn.byTechnique") }}</p>
                    <RecipeShelf :ids="examples"
                /></template>
            </RecipeShelf>
            <template v-else
                ><p class="minor">{{ t("learn.byTechnique") }}</p>
                <RecipeShelf :ids="examples"
            /></template>
        </section>
    </main>
</template>
<style scoped>
.gear-assortment {
    display: grid;
    grid-template-columns: minmax(230px, 20%) minmax(330px, 1fr) minmax(290px, 30%);
    gap: 1rem;
    min-height: 510px;
}
.gear-assortment .selector {
    padding: 0.92rem;
    max-height: 620px;
}
.selector .segment,
.selector input {
    flex: none;
    width: 100%;
}
.selector .segment button {
    flex: 1;
}
.gear-links {
    position: relative;
    min-height: 0;
}
.gear-links a {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 0.93rem;
    color: var(--ink);
    text-decoration: none;
    padding: 0.62rem 0.5rem;
    line-height: 1.45;
    border-bottom: 1px solid var(--line);
}
.gear-links small {
    display: block;
    font-size: 0.8rem;
}
.gear-links a > span + span {
    color: var(--muted);
    font-size: 0.8rem;
}
.gear-links a:hover,
.gear-links [aria-current="page"] {
    background: var(--tint);
    color: var(--copper);
    border-left: 3px solid var(--copper);
}
.display-case {
    min-width: 0;
    min-height: 410px;
    border-radius: 9px;
    overflow: hidden;
}
.gear-assortment article h2 {
    font-size: 1.92rem;
}
.gear-assortment p {
    font-size: 0.94rem;
    margin-top: 0.26rem;
}
.gear-assortment article .cta {
    margin-top: auto;
}
.gear-assortment article .text-btn {
    font-size: 1.2rem;
    padding: 0.15rem 0.4rem;
}
@media (max-width: 1024px) {
    .gear-assortment {
        grid-template-columns: 240px 1fr;
    }
    .gear-assortment article {
        grid-column: 1/-1;
    }
    .gear-assortment .selector {
        max-height: 458px;
    }
}
@media (max-width: 700px) {
    .gear-assortment {
        display: flex;
        flex-direction: column;
    }
    .gear-assortment .selector {
        max-height: 228px;
        gap: 0.5rem;
    }
    .gear-links {
        display: grid;
        grid-template-columns: 1fr 1fr;
    }
    .gear-links a {
        font-size: 0.83rem;
    }
    .gear-links a > span + span {
        display: none;
    }
    .display-case {
        height: 345px;
        min-height: 0;
    }
}
</style>
