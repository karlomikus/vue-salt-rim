<script setup lang="ts">
import { computed, ref, shallowRef, onMounted, watch, nextTick } from "vue";
import { useRouter, useRoute } from "vue-router";
import { useBarLanguage } from "@/composables/useBarLanguage";
import api from "@/api/BarAssistantClient";
import { unitHandler } from "@/composables/useUnits";
import { useConfirm } from "@/composables/confirm";
import terms from "@catalog/terms.json";
import { useWorkshop, recipeById, type Mix } from "@/simulation/useWorkshop";
import { analyze, portionFor, fmt, substitute, sumMl, resized, bottle, type Formula, type Material, type Dose } from "@/simulation/core/recipe";
import { glassModels, glassOf, adjustDose } from "@/simulation/core/plan";
import { reviseSteps, stepText } from "@/simulation/core/recording";
import { mixOf, withWater, toolsFor, defaultMix } from "@/simulation/core/lab";
import MaterialList from "@/simulation/MaterialList.vue";
import RecipeSelect from "@/simulation/RecipeSelect.vue";
import SaveMix from "@/simulation/SaveMix.vue";
import MixStats from "@/simulation/MixStats.vue";
import BlendComparison from "@/simulation/BlendComparison.vue";

const { t, zh, term, name, itemName, qty, text, ingredientNote } = useBarLanguage();

function recipeMix(d: Formula) {
    return mixOf({ ...d, name: name(d), instructions: text(d, "instructions"), garnish: text(d, "garnish") });
}
const route = useRoute(),
    router = useRouter(),
    confirm = useConfirm();
const { workspace, loading, error, load, price, currency, write, handoff, pickup } = useWorkshop();
const parent = shallowRef<Formula | null>(null);
const current = shallowRef<Mix>(defaultMix(null));
const reference = shallowRef<Mix>();
const beforeSwap = shallowRef<Mix>();
const compareSwap = ref(false);
const comparison = computed(() => (compareSwap.value && beforeSwap.value ? { ...beforeSwap.value, name: t("lab.before") } : reference.value));
const mixName = ref("");
const ratio = ref(10);
const status = ref("");
const alert = ref("");
const replacing = ref<number>();
const estimate = ref<number>();
const dirty = ref(false);
const lastId = ref<number>();
const save = ref(false);
const note = ref("");
const pending = ref(false);
const notesSaved = ref(false);
const form = ref<HTMLElement>();
const compare = ref<HTMLElement>();
const chooser = ref<HTMLElement>();
const source = ref(false);
const scale = ref(1);
const origin = computed(() => (parent.value ? recipeMix(parent.value) : null));
const stock = computed(() => workspace.value!.stock);
const stats = computed(() => analyze(current.value.parts, current.value.water, stock.value, price.value));
const separateMl = computed(() => sumMl(current.value.parts.filter((p) => p.separate)));
const units = [...new Set(["ml", "oz", "cl", "dash", "barspoon", "whole", "leaves", "topup", ...Object.keys(terms.units)])];
const ready = computed(() => !!current.value.parts.length && current.value.water <= 100000 && current.value.parts.every((p) => p.amount > 0 || p.unspecified));
const savedMix = computed(() => ({ ...current.value, name: mixName.value.trim() }));
const alternatives = computed(() => {
    if (replacing.value === undefined) return [];
    const p = current.value.parts[replacing.value]!;
    const suggested = new Set([...(p.alternatives ?? []).map((it) => it.ingredient.id), ...(stock.value.get(p.id)?.can_be_substituted_with ?? []).map((it) => it.id)]);
    return [...suggested].filter((id) => stock.value.has(id)).map((id) => stock.value.get(id)!);
});
const isRecipe = computed(() => !!parent.value && !source.value && !dirty.value);
const activeModel = computed(() => glassOf(current.value.glass));
const nativeWater = computed(() => current.value.method?.dilution_percentage ?? 0);
let request = 0;

function restore(mix: Mix) {
    current.value = mix;
    beforeSwap.value = undefined;
    compareSwap.value = false;
    const total = sumMl(mix.parts);
    ratio.value = total ? fmt((mix.water / total) * 100) : nativeWater.value;
    replacing.value = estimate.value = undefined;
    scale.value = 1;
    save.value = false;
    alert.value = status.value = "";
}
function assign(mix: Mix, parentRecipe: Formula | null, transferred = false) {
    parent.value = parentRecipe;
    source.value = transferred;
    dirty.value = false;
    reference.value = parentRecipe ? recipeMix(parentRecipe) : undefined;
    mixName.value = transferred && mix.name ? mix.name : parentRecipe ? t("lab.variantName", { name: name(parentRecipe) }) : mix.name;
    note.value = "";
    notesSaved.value = false;
    restore(mix);
}
function empty() {
    const method = workspace.value!.methods.find((m) => m.zh?.model === "build") ?? workspace.value!.methods[0] ?? null;
    assign(defaultMix(method), null);
}
async function loadMix() {
    if (route.name !== "lab" || !workspace.value) return;
    const n = ++request;
    try {
        error.value = "";
        const shared = route.query.draft ? pickup() : undefined;
        if (shared) assign(shared.mix, shared.parent, true);
        else if (route.query.recipe) {
            const d = await recipeById(String(route.query.recipe));
            if (request !== n) return;
            assign(recipeMix(d), d);
        } else {
            empty();
            const ingredient = stock.value.get(Number(route.query.ingredient));
            if (ingredient) add(ingredient);
        }
        if (route.query.compare) {
            const d = await recipeById(String(route.query.compare));
            if (request === n) reference.value = recipeMix(d);
        }
    } catch (e) {
        error.value = (e as Error).message;
    }
}
async function initialize() {
    await load();
    await loadMix();
}
onMounted(initialize);
watch(() => route.fullPath, loadMix);
function chooseRecipe(id?: number) {
    function run() {
        const query = id ? { recipe: String(id) } : {};
        if (router.resolve({ name: "lab", query }).fullPath === route.fullPath) void loadMix();
        else void router.replace({ name: "lab", query });
    }
    if (dirty.value && current.value.parts.length)
        confirm.show(t("lab.resetHint"), {
            onResolved: (d: { close: () => void }) => {
                d.close();
                run();
            },
        });
    else run();
}
async function loadReference(id: number) {
    try {
        const d = await recipeById(String(id));
        reference.value = recipeMix(d);
        compareSwap.value = false;
        alert.value = "";
    } catch (e) {
        alert.value = (e as Error).message;
    }
}
function update(patch: Partial<Mix>, calculate = true) {
    dirty.value = true;
    status.value = "";
    alert.value = "";
    const prev = current.value;
    const steps = patch.method ? undefined : patch.parts ? reviseSteps(prev, patch.parts, stock.value) : prev.steps;
    const instructions = patch.method ? "" : patch.parts ? (steps && zh.value ? stepText(steps) : "") : prev.instructions;
    const m = { ...prev, ...patch, instructions, steps, vessel: undefined };
    if (calculate) m.water = withWater(m.parts, ratio.value);
    current.value = m;
}
function changeMethod(e: Event) {
    const method = workspace.value!.methods.find((m) => m.id === Number((e.target as HTMLSelectElement).value))!;
    ratio.value = method.dilution_percentage;
    update({ method, tools: toolsFor(method) });
}
function adjustWater(value: number) {
    ratio.value = Math.max(0, Number(value) || 0);
    update({});
}
function changePart(n: number, next: Dose) {
    const parts = [...current.value.parts];
    parts[n] = next;
    update({ parts });
}
function changeUnit(n: number, p: Dose, unit: string) {
    const amount = unitHandler.isUnitConvertable(p.units) && unitHandler.isUnitConvertable(unit) ? unitHandler.convertFromTo(p.units, Math.max(0, p.amount), unit) : p.amount;
    changePart(n, adjustDose(p, Number(amount.toFixed(4)), unit));
}
function changeAmount(n: number, p: Dose, value: string) {
    changePart(n, adjustDose(p, Math.max(0, Number(value))));
}
function remove(n: number) {
    replacing.value = estimate.value = undefined;
    update({ parts: current.value.parts.filter((_, index) => n !== index) });
}
function pin() {
    compareSwap.value = false;
    reference.value = { ...current.value, name: mixName.value || t("lab.currentTrial") };
    status.value = t("lab.pinned");
}
function applyScale(multiplier: number) {
    if (multiplier <= 0) return;
    update({ parts: current.value.parts.map((p) => resized(p, multiplier / scale.value)) });
    scale.value = multiplier;
}
function replace(n: number) {
    replacing.value = replacing.value === n ? undefined : n;
    if (replacing.value !== undefined && matchMedia("(max-width:780px)").matches) chooser.value?.scrollIntoView({ block: "center" });
}
function add(m: Material) {
    lastId.value = m.id;
    if (replacing.value !== undefined) {
        const n = replacing.value;
        const part = current.value.parts[n]!;
        if (part.id === m.id) {
            replacing.value = undefined;
            return;
        }
        beforeSwap.value = current.value;
        compareSwap.value = true;
        changePart(n, substitute(part, m));
        status.value = t("lab.replaced");
        replacing.value = undefined;
    } else {
        const part = portionFor(m);
        const { units: unit, amount } = part;
        const hit = current.value.parts.findIndex((p) => p.id === m.id && p.units === unit);
        if (hit !== -1) {
            const prior = current.value.parts[hit]!;
            changePart(hit, adjustDose(prior, prior.amount + amount));
        } else update({ parts: [...current.value.parts, part] });
        status.value = t("lab.added", { ingredient: name(m) });
    }
}
function toStudio() {
    handoff(savedMix.value, parent.value);
    router.push({ name: "studio", query: { draft: "1" } });
}
async function showSave() {
    save.value = true;
    await nextTick();
    form.value?.scrollIntoView({ block: "center", behavior: "smooth" });
}
async function saveNote() {
    pending.value = true;
    try {
        await api.saveNote({ resource_id: parent.value!.id, resource: "cocktail", note: note.value.trim() });
        note.value = "";
        notesSaved.value = true;
    } catch (e) {
        alert.value = (e as Error).message;
    } finally {
        pending.value = false;
    }
}
</script>

<template>
    <main class="expand lab-page">
        <div class="bar-title">
            <div class="stack-sm">
                <div class="row">
                    <h1>{{ t("learn.lab") }}</h1>
                    <span class="level">{{ t("lab.live") }}</span>
                </div>
            </div>
            <div class="row">
                <RecipeSelect @select="chooseRecipe" />
                <button class="control" type="button" @click="chooseRecipe()">{{ t("lab.reset") }}</button>
            </div>
        </div>
        <p v-if="loading" role="status">{{ t("learn.loading") }}</p>
        <div v-else-if="error" class="sheet row" role="alert">
            {{ error }}<button type="button" class="control" @click="initialize">{{ t("learn.retry") }}</button>
        </div>
        <div v-else-if="!workspace?.materials.length">
            <RouterLink :to="{ name: 'ingredients' }">{{ t("learn.noBarData") }}</RouterLink>
        </div>
        <template v-else>
            <div class="lab-layout">
                <aside ref="chooser" class="sheet stack materials">
                    <h3>{{ t(replacing !== undefined ? "lab.substitute" : "lab.stock") }}</h3>
                    <div v-if="replacing !== undefined" class="callout">
                        {{ t("lab.replacing", { name: name(stock.get(current.parts[replacing]!.id)!) }) }}
                        <button class="text-btn" type="button" @click="replacing = undefined">{{ t("learn.cancel") }}</button>
                        <div v-if="alternatives.length" class="stack-sm">
                            <small>{{ t("lab.suggestions") }}</small>
                            <button v-for="m in alternatives" :key="m.id" type="button" class="control" @click="add(m)">{{ name(m) }}</button>
                        </div>
                    </div>
                    <MaterialList :materials="workspace.materials" :selected="lastId" :featured="alternatives.map((a) => a.id)" @choose="add" />
                </aside>
                <div class="editor stack">
                    <section class="sheet stack">
                        <div class="spread">
                            <div>
                                <span v-if="source" class="label">{{ t("lab.source") }}</span>
                                <h2>{{ parent ? name(parent) : t("lab.editing") }}</h2>
                                <RouterLink v-if="parent" :to="{ name: 'cocktails.show', params: { id: parent.slug } }">{{ t("learn.back") }} ↗</RouterLink>
                            </div>
                            <button type="button" class="control" :disabled="!ready" data-testid="pin" @click="pin">{{ t("lab.pin") }}</button>
                        </div>
                        <div class="fields">
                            <label
                                >{{ t("learn.glasses") }}
                                <select :value="current.glass" @change="update({ glass: glassModels[($event.target as HTMLSelectElement).selectedIndex]!.model }, false)">
                                    <option v-for="g in glassModels" :key="g.model" :value="g.model">{{ itemName(g) }} · {{ g.capacity }} ml</option>
                                </select>
                            </label>
                            <label
                                >{{ t("learn.methods") }}
                                <select :value="current.method?.id" @change="changeMethod">
                                    <option v-if="!current.method" selected disabled>{{ t("lab.noMethod") }}</option>
                                    <option v-for="m in workspace.methods" :key="m.id" :value="m.id">{{ name(m) }}</option>
                                </select>
                            </label>
                        </div>
                        <div class="spread dose-head">
                            <h3>{{ t("lab.dose") }}</h3>
                            <output v-if="current.parts.length" class="live-readout tabular" :aria-label="t('lab.live')">
                                <i :style="{ background: stats.color }"></i> {{ fmt(stats.total) }} ml · {{ stats.abv === null ? "—" : stats.abv + "%" }} ABV
                            </output>
                            <select
                                v-if="current.parts.length"
                                :value="scale"
                                :aria-label="t('lab.scale')"
                                @change="applyScale(Number(($event.target as HTMLSelectElement).value))"
                            >
                                <option v-for="factor in [0.5, 1, 1.5, 2, 3, 4]" :key="factor" :value="factor">× {{ factor }}</option>
                            </select>
                        </div>
                        <p v-if="!current.parts.length" class="empty">{{ t("lab.empty") }}</p>
                        <div v-else class="composition" :aria-label="t('lab.formula')">
                            <i
                                v-for="(p, i) in current.parts"
                                :key="i"
                                :title="name(stock.get(p.id)!) + ' · ' + qty(p)"
                                :style="{ background: bottle(stock.get(p.id)!).color, flex: p.ml }"
                            ></i>
                        </div>
                        <div v-for="(p, i) in current.parts" :key="p.id + '-' + i" class="ingredient-row" :class="{ active: replacing === i }" :data-row="p.id">
                            <div class="dose-row">
                                <div class="ingredient-title">
                                    <RouterLink :to="{ name: 'ingredients.show', params: { id: p.id } }">{{ name(stock.get(p.id)!) }}</RouterLink>
                                    <small v-if="p.separate">{{ t("bench.separate") }}</small>
                                    <small>{{ p.ml && stats.base ? fmt((p.ml / stats.base) * 100) + "%" : "—" }} {{ p.optional ? "· " + t("learn.optional") : "" }}</small>
                                </div>
                                <input
                                    :value="p.amount"
                                    type="number"
                                    min="0"
                                    step="any"
                                    class="amount"
                                    :aria-label="name(stock.get(p.id)!) + ' ' + t('learn.amount')"
                                    @input="changeAmount(i, p, ($event.target as HTMLInputElement).value)"
                                />
                                <select
                                    :value="p.units"
                                    :aria-label="name(stock.get(p.id)!) + ' ' + t('learn.unit')"
                                    @change="changeUnit(i, p, ($event.target as HTMLSelectElement).value)"
                                >
                                    <option v-for="u in [...new Set([p.units, ...units])]" :key="u" :value="u">
                                        {{ unitHandler.isUnitConvertable(u) ? u : term(u, "units") }}
                                    </option>
                                </select>
                                <button type="button" class="text-btn" data-testid="substitute" :aria-pressed="replacing === i" @click="replace(i)">{{ t("lab.swap") }}</button>
                                <button type="button" class="text-btn remove" :aria-label="t('learn.remove') + ' ' + name(stock.get(p.id)!)" @click="remove(i)">×</button>
                            </div>
                            <div class="row">
                                <input
                                    type="range"
                                    min="0"
                                    :max="Math.max(p.units === 'ml' ? 150 : p.units === 'cl' ? 15 : 6, Math.ceil(p.amount))"
                                    :step="p.units === 'ml' ? 0.5 : 0.125"
                                    :value="p.amount"
                                    :aria-label="name(stock.get(p.id)!) + ' ' + t('lab.ratio')"
                                    @input="changeAmount(i, p, ($event.target as HTMLInputElement).value)"
                                />
                                <button
                                    v-if="!unitHandler.isUnitConvertable(p.units)"
                                    class="text-btn"
                                    type="button"
                                    :title="t('lab.customVolume')"
                                    @click="estimate = estimate === i ? undefined : i"
                                >
                                    ≈ {{ p.ml ? fmt(p.ml) + " ml" : "—" }} ✎
                                </button>
                            </div>
                            <div v-if="estimate === i" class="stack-sm">
                                <label
                                    >{{ t("lab.customVolume")
                                    }}<input
                                        type="number"
                                        min="0"
                                        step="any"
                                        :value="p.ml"
                                        @input="changePart(i, { ...p, ml: Math.max(0, Number(($event.target as HTMLInputElement).value)) })"
                                /></label>
                                <small>{{ t("lab.explainVolume") }}</small>
                            </div>
                            <small v-if="p.note">{{ ingredientNote(p.note, parent?.zh?.ingredient_notes?.[stock.get(p.id)!.catalog_id ?? ""]) }}</small>
                        </div>
                        <div class="spread">
                            <label class="water"
                                >{{ t("lab.dilution") }}
                                <input :value="ratio" type="number" min="0" step=".5" @input="adjustWater(Number(($event.target as HTMLInputElement).value))" /> %</label
                            >
                            <button type="button" class="text-btn" @click="adjustWater(nativeWater)">{{ t("learn.methods") }} · {{ nativeWater }}%</button>
                        </div>
                        <small>{{ t("lab.ruleWater") }}</small>
                        <small v-if="current.water > 100000" class="warn">{{ t("lab.waterLimit") }}</small>
                        <div v-if="beforeSwap" class="callout">
                            {{ t("lab.noteSwap") }} <button type="button" class="text-btn" @click="restore(beforeSwap!)">{{ t("lab.undoSwap") }}</button>
                        </div>
                        <p v-if="status" class="hint" role="status">{{ status }}</p>
                        <p v-if="alert" role="alert" class="warn">{{ alert }}</p>
                        <div class="row">
                            <button v-if="write" class="cta" type="button" data-testid="save-mix" :disabled="!ready" @click="showSave">
                                {{ t(parent ? "lab.variant" : "lab.save") }}
                            </button>
                            <button
                                class="control"
                                type="button"
                                :disabled="!ready || stats.total - separateMl > 4000 || separateMl > 600"
                                :title="t('lab.pourHint')"
                                @click="toStudio"
                            >
                                {{ t("lab.pour") }}
                            </button>
                            <button v-if="comparison" type="button" class="text-btn" @click="compare?.scrollIntoView({ behavior: 'smooth' })">{{ t("lab.viewCompare") }} ↓</button>
                        </div>
                        <small v-if="!write">{{ t("lab.readOnly") }}</small>
                        <small v-else-if="current.parts.length && current.water <= 100000 && !ready" class="warn">{{ t("lab.manual") }}</small>
                        <small v-if="!isRecipe">{{ t("lab.noStock") }}</small>
                        <button v-if="origin && dirty" type="button" class="text-btn" @click="assign(origin!, parent)">{{ t("lab.resetOrigin") }}</button>
                    </section>
                    <details v-if="parent" class="sheet">
                        <summary>{{ t("lab.addNote") }}</summary>
                        <div class="stack-sm">
                            <label>{{ t("lab.notes") }}<textarea v-model="note" rows="4" :placeholder="t('lab.realTaste')"></textarea></label>
                            <button type="button" class="control" :disabled="pending || !note.trim()" @click="saveNote">{{ t("learn.save") }}</button>
                            <small v-if="notesSaved" role="status">{{ t("lab.noteSaved") }}</small>
                        </div>
                    </details>
                </div>
                <aside class="sheet stack live">
                    <div class="spread">
                        <h3>{{ t("lab.live") }}</h3>
                        <select v-if="workspace.categories.length" v-model="price" :aria-label="t('lab.price')">
                            <option v-for="c in workspace.categories" :key="c.id" :value="c.id">{{ c.name }} · {{ c.currency }}</option>
                        </select>
                    </div>
                    <small v-if="separateMl">{{ t("lab.separateHint", { ml: fmt(separateMl) }) }}</small>
                    <MixStats :separate="separateMl" :stats="stats" :capacity="activeModel.capacity" :stock="stock" :currency="currency" />
                    <details>
                        <summary>{{ t("lab.rule") }}</summary>
                        <p class="minor">{{ t("lab.calc") }} {{ t("lab.costBasis") }}</p>
                    </details>
                </aside>
            </div>
            <div v-if="save" ref="form">
                <SaveMix :mix="savedMix" :workspace="workspace" :parent="parent" @close="save = false" @saved="(id) => router.push({ name: 'cocktails.show', params: { id } })" />
            </div>
            <section ref="compare" class="sheet stack lab-comparison" data-testid="comparison">
                <div class="spread">
                    <h2>{{ t("lab.both") }}</h2>
                    <div class="row">
                        <small>{{ t("lab.selectCompare") }}</small
                        ><RecipeSelect @select="loadReference" />
                    </div>
                </div>
                <div v-if="reference && beforeSwap" class="segment" role="group" :aria-label="t('lab.compareWith')">
                    <button type="button" :aria-pressed="!compareSwap" @click="compareSwap = false">{{ t("lab.reference") }}</button>
                    <button type="button" :aria-pressed="compareSwap" @click="compareSwap = true">{{ t("lab.before") }}</button>
                </div>
                <template v-if="comparison">
                    <BlendComparison :left="comparison" :right="savedMix" :stock="stock" :price="price" :currency="currency" />
                    <div>
                        <button
                            type="button"
                            class="control"
                            @click="
                                restore(comparison!);
                                dirty = true;
                            "
                        >
                            {{ t("lab.restore") }}
                        </button>
                    </div>
                </template>
                <p v-else class="minor">{{ t("lab.noCompare") }}</p>
            </section>
        </template>
    </main>
</template>
<style scoped>
.lab-layout {
    display: grid;
    grid-template-columns: clamp(218px, 20vw, 290px) minmax(0, 1fr) clamp(320px, 27vw, 402px);
    align-items: start;
    gap: 1rem;
}
.materials,
.live {
    position: sticky;
    top: 1rem;
}
.materials {
    height: clamp(440px, calc(100dvh - 225px), 860px);
}
.materials :deep(.material-list) {
    flex: 1;
}
.live {
    max-height: calc(100dvh - 2rem);
    overflow: auto;
    scrollbar-width: thin;
}
.live select {
    max-width: 10rem;
}
.composition {
    display: flex;
    height: 12px;
    border-radius: 3px;
    overflow: hidden;
    background: var(--line);
}
.composition i {
    height: 100%;
    box-shadow: inset 0 0 0 1px #735d4624;
    transition: flex 0.14s;
}
.empty {
    min-height: 128px;
    display: grid;
    place-items: center;
    color: var(--muted);
    font-size: 0.95rem;
    text-align: center;
    border: 1px dashed var(--line);
    border-radius: 5px;
    padding: 1rem;
}
.dose-row {
    display: grid;
    grid-template-columns: minmax(90px, 1fr) 5.5rem 5.2rem auto auto;
    align-items: center;
    gap: 0.6rem;
}
.ingredient-row {
    display: grid;
    gap: 0.35rem;
    padding-bottom: 0.85rem;
    border-bottom: 1px solid var(--line);
}
.ingredient-row.active {
    box-shadow: 0 0 0 0.45rem var(--tint);
    background: var(--tint);
}
.ingredient-title {
    display: flex;
    flex-direction: column;
    font-size: 0.96rem;
    overflow-wrap: anywhere;
}
.ingredient-title a {
    text-decoration: none;
    font-weight: 600;
    color: var(--ink);
}
.ingredient-row input[type="range"] {
    flex: 1;
    min-width: 64px;
    height: 13px;
}
.ingredient-row button.remove {
    font-size: 1.4rem;
    color: var(--muted);
    width: 1.45rem;
}
label.water {
    display: flex;
    align-items: center;
    color: var(--ink);
}
.water input {
    width: 5.8rem;
}
.lab-comparison {
    margin-top: 1rem;
    scroll-margin-top: 1rem;
    min-height: 170px;
}
.lab-comparison .row {
    z-index: 1;
}
.lab-page summary {
    font-size: 0.91rem;
    color: var(--copper);
}
.lab-page details[open] summary {
    margin-bottom: 0.8rem;
}
.live-readout {
    display: none;
}
@media (max-width: 1110px) {
    .dose-head {
        position: sticky;
        top: 0;
        z-index: 2;
        padding: 0.4rem 0;
        border-bottom: 1px solid var(--line);
        background: var(--paper);
    }
    .live-readout {
        display: flex;
        align-items: center;
        font-size: 0.88rem;
        color: var(--ink);
        gap: 0.28rem;
    }
    .live-readout i {
        width: 0.85rem;
        height: 0.85rem;
        border-radius: 50%;
        border: 1px solid var(--line);
    }
    .lab-layout {
        grid-template-columns: minmax(202px, 25%) minmax(0, 1fr);
    }
    .live {
        position: relative;
        top: auto;
        max-height: none;
        grid-column: 2;
    }
    .materials {
        grid-row: 1/3;
    }
}
@media (max-width: 780px) {
    .lab-layout {
        display: flex;
        flex-direction: column;
        align-items: stretch;
    }
    .materials {
        height: 315px;
        position: relative;
        top: auto;
    }
    .materials .callout {
        max-height: 104px;
        overflow: auto;
    }
    .dose-head select {
        padding: 0.3rem;
    }
    .lab-layout .dose-head {
        gap: 0.38rem;
    }
    .dose-head h3 {
        font-size: 0.96rem;
    }
    .live-readout {
        font-size: 0.83rem;
    }
    .dose-row {
        grid-template-columns: minmax(0, 1fr) 4.6rem 4rem auto auto;
        gap: 0.3rem;
    }
    .dose-row .amount,
    .dose-row select {
        padding: 0.35rem 0.25rem;
    }
    .ingredient-title {
        font-size: 0.91rem;
    }
}
</style>
