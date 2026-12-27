<script setup lang="ts">
import { usePracticeLanguage } from "@/composables/usePracticeLanguage";
import { computed, ref, shallowRef, proxyRefs, provide, onMounted, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useMediaQuery, useStorage } from "@vueuse/core";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { useConfirm } from "@/composables/confirm";
import { recipeById, useWorkshop, type Mode, type Mix } from "@/simulation/useWorkshop";
import { counterKey, useCounter } from "@/simulation/useCounter";
import { glassModels, glassOf, tools, toolOf, vesselOf } from "@/simulation/core/plan";
import { analyze, fmt, fromRecipe, isTopUp, type Dose, type Material } from "@/simulation/core/recipe";
import { iceVolume } from "@/simulation/core/ice";
import { dilution, contents, vessels, volume } from "@/simulation/core/engine";
import type { SceneItem, ToolId, SceneProps, VesselId } from "@/simulation/rendering/types";
import RecipeSelect from "@/simulation/RecipeSelect.vue";
import MaterialList from "@/simulation/MaterialList.vue";
import BarControls from "@/simulation/BarControls.vue";
import MixStats from "@/simulation/MixStats.vue";
import SaveMix from "@/simulation/SaveMix.vue";
import BarScene from "@/simulation/rendering/BarScene.vue";
import { loadStage } from "@/simulation/rendering/loadStage";

const { caution, notices } = usePracticeLanguage();
const { t, zh, name, text, itemName, gearCopy, qty } = useBarLanguage();
const { workspace, loading, error, load, price, currency, write, handoff, pickup } = useWorkshop();
const bar = proxyRefs(useCounter(workspace));
provide(counterKey, bar);
const route = useRoute();
const router = useRouter();
const confirm = useConfirm();
const stage = ref<InstanceType<typeof BarControls>>();
const scene = ref<InstanceType<typeof BarScene>>();
const displayed = computed(() => (bar.animating && scene.value?.displayed ? scene.value.displayed : bar.scene));
const takingPhoto = ref(false);
const photo = shallowRef<Blob>();
const tab = ref<"ingredients" | "tools" | "glasses">("ingredients");
const view = ref<SceneProps["view"]>("front");
const rendering = useStorage<"auto" | "simple" | "3d">("studio.mode", "auto");
const actual = ref<"3d" | "simple">();
const audio = useStorage("studio.sfx", 0.32);
const muted = useStorage("studio.muted", false);
const expanded = ref(false);
const compact = useMediaQuery("(max-width: 990px)");
const phone = useMediaQuery("(max-width: 760px)");
const showRecipe = ref(false);
const saving = shallowRef<Mix>();
const refresh = ref(false);
const ready = ref(false);
const chooseMode = ref<Mode>("guide");
const initial = shallowRef<Mix>();
const form = ref<HTMLElement>();
const activeGlass = computed(() => glassOf(bar.glass));
const goal = computed(() => (bar.recipe ? fromRecipe(bar.recipe) : []));
const reference = computed(() => bar.recipe?.ingredients?.map((i) => i.ingredient.id));
const comparison = computed(() => {
    const expected = goal.value,
        actual = bar.inputParts;
    return [...new Set([...expected, ...actual].map((p) => p.id))].map((id) => {
        const a = actual.filter((p) => p.id === id),
            b = expected.filter((p) => p.id === id);
        const copy = (rows: Dose[]) => rows.map((p) => qty(p)).join(" + ") || "—";
        return {
            id,
            expected: copy(b),
            actual: copy(a),
            match:
                a.length > 0 && b.length > 0 && a.every((p) => p.ml) && b.every((p) => p.ml)
                    ? Math.abs(a.reduce((n, p) => n + p.ml, 0) - b.reduce((n, p) => n + p.ml, 0)) < 0.005
                    : copy(a) === copy(b),
        };
    });
});
const glassChanged = computed(() => (bar.recipe?.glass ? bar.glass !== bar.recipe.glass.zh?.model : false));
const finished = computed(() => bar.state.finished);
const showReview = computed(() => finished.value && !expanded.value);
const remainingIce = computed(() => vessels.filter((id) => id !== "glass" && bar.scene[id].iceMl));
const stats = computed(() => analyze(contents(bar.cup), dilution(bar.cup), bar.stock, price.value));
const last = computed(() => bar.jobs.at(-1));
const loadingId = ref(0);
const unserved = computed(() => vessels.some((id) => id !== "glass" && !(bar.separate && id === "mixing") && contents(bar.state.cups[id]).length));

const companion = computed(() => (bar.separate ? contents(bar.state.cups.mixing) : []));
const sideStats = computed(() => analyze(companion.value, dilution(bar.state.cups.mixing), bar.stock, price.value));

let supplies: Promise<void>;
async function openRoute() {
    if (route.name !== "studio") return;
    const ticket = ++loadingId.value;
    refresh.value = true;
    saving.value = undefined;
    showRecipe.value = false;
    view.value = "front";
    try {
        const transfer = route.query.draft ? pickup() : undefined;
        const [d] = await Promise.all([transfer?.parent ?? (route.query.recipe ? recipeById(String(route.query.recipe)) : null), supplies]);
        if (ticket !== loadingId.value || !workspace.value) return;
        const mode = transfer || !d ? "free" : route.query.mode === "challenge" ? "challenge" : "guide";
        initial.value = transfer?.mix;
        const model = glassModels.find((g) => g.model === route.query.glass);
        const utensil = tools.find((o) => o.model === route.query.tool);
        bar.start(d, mode, transfer?.mix, model?.model);
        if (route.query.step) bar.practiceFrom(Number(route.query.step));
        tab.value = model ? "glasses" : utensil ? "tools" : "ingredients";
        if (utensil) chooseTool(utensil.model);
        ready.value = true;
        error.value = "";
    } catch (e) {
        if (ticket === loadingId.value) error.value = (e as Error).message;
    } finally {
        if (ticket === loadingId.value) refresh.value = false;
    }
}
function initialize() {
    supplies = load();
    if (rendering.value !== "simple") void loadStage();
    void openRoute();
}
onMounted(initialize);
watch(() => route.fullPath, openRoute);
function protect(run: () => void) {
    if (!bar.hasWork || finished.value) return run();
    confirm.show(t("bench.confirm"), {
        onResolved: (dialog: { close: () => void }) => {
            dialog.close();
            run();
        },
    });
}
function navigate(mode: Mode, id?: number) {
    chooseMode.value = mode;
    if (!id && mode !== "free") {
        document.querySelector<HTMLInputElement>(".studio-page .recipe-select input")?.focus();
        bar.status(t("bench.selectRecipe"));
        return;
    }
    const query = mode === "free" ? {} : { recipe: String(id), mode };
    protect(() => {
        if (router.resolve({ name: "studio", query }).fullPath === route.fullPath) void openRoute();
        else void router.replace({ name: "studio", query });
    });
}
function restart() {
    protect(() => {
        saving.value = undefined;
        bar.start(bar.recipe, bar.mode, initial.value, glassModels.find((g) => g.model === route.query.glass)?.model);
        view.value = "front";
    });
}
function iceLabel(id: VesselId) {
    const v = displayed.value[id];
    if (v.iceMix)
        return Object.entries(v.iceMix)
            .map(([kind, ml]) => t("bench.ice." + kind) + " " + fmt(ml) + " ml")
            .join(" · ");
    return v.iceMl ? t("bench.iceEstimate", { kind: t("bench.ice." + v.ice), ml: fmt(v.iceMl) }) : undefined;
}
function pick(item: SceneItem) {
    if (bar.busy || finished.value) return;
    if (item === "bottle") {
        tab.value = "ingredients";
        return;
    }
    if (item === "tool") {
        tab.value = "tools";
        return;
    }
    if (item === "ice" || item === "garnish") return bar.drop(item, bar.expected?.to ?? bar.target);
    if (bar.guided && bar.expected) {
        if (bar.expected.to === item || bar.expected.from === item) bar.execute(bar.expected);
        else bar.status(t("bench.aim"), true);
        return;
    }
    if (item !== bar.target && bar.cup.layers.length) bar.source = bar.target;
    bar.target = item;
}
function chooseTool(id: ToolId) {
    if (bar.busy || finished.value) return;
    if (bar.guided && bar.expected?.tool && bar.expected.tool !== id) return bar.status(t("bench.aim"), true);
    bar.tool = id;
    const vessel = vesselOf(id);
    if (vessel && !bar.guided) bar.target = vessel;
    stage.value?.selectTool(id);
    if (!bar.guided) bar.status(gearCopy(toolOf(id).en).usage);
}
function chooseMaterial(m: Material) {
    if (bar.busy || finished.value) return;
    if (bar.guided) {
        if (bar.expected?.part?.id !== m.id) bar.status(t("bench.aim"), true);
        else bar.status(name(m) + " · " + qty(bar.expected.part));
        return;
    }
    bar.select(m);
    bar.status(name(m));
}
async function save() {
    if (!saving.value) {
        takingPhoto.value = true;
        try {
            photo.value = (await scene.value?.snapshot()) ?? undefined;
            if (!finished.value) return;
            saving.value = bar.exportMix();
        } finally {
            takingPhoto.value = false;
        }
    }
    window.requestAnimationFrame(() => form.value?.scrollIntoView({ block: "center", behavior: "smooth" }));
}
function toLab() {
    handoff(bar.exportMix(), bar.recipe);
    router.push({ name: "lab", query: { draft: "1" } });
}
</script>
<template>
    <main class="expand studio-page" :class="{ expanded }">
        <div class="bar-title">
            <div class="row">
                <h1>{{ t("learn.studio") }}</h1>
                <RouterLink v-if="bar.recipe" :to="{ name: 'cocktails.show', params: { id: bar.recipe.slug } }" class="target-link">{{ name(bar.recipe) }} ↗</RouterLink>
            </div>
            <div class="row">
                <RecipeSelect @select="(id) => navigate(bar.mode === 'free' ? chooseMode : bar.mode, id)" />
                <div class="segment" role="group" :aria-label="t('learn.studio')">
                    <button
                        v-for="m in ['guide', 'challenge', 'free'] as const"
                        :key="m"
                        type="button"
                        :aria-pressed="bar.mode === m"
                        :disabled="refresh"
                        @click="m !== bar.mode && navigate(m, bar.recipe?.id)"
                    >
                        {{ t("bench." + m) }}
                    </button>
                </div>
            </div>
        </div>
        <p v-if="loading || (refresh && !ready)" role="status" class="sheet">{{ t("learn.loading") }}</p>
        <div v-else-if="error" role="alert" class="sheet row">
            {{ error }}<button type="button" class="control" @click="initialize">{{ t("learn.retry") }}</button
            ><RouterLink :to="{ name: 'studio' }">{{ t("bench.free") }}</RouterLink>
        </div>
        <div v-else-if="!workspace?.materials.length" class="sheet">
            <RouterLink :to="{ name: 'ingredients' }">{{ t("learn.noBarData") }}</RouterLink>
        </div>
        <template v-else>
            <div class="studio-layout" :inert="refresh" :aria-busy="refresh">
                <aside v-show="!finished" class="sheet stock stack">
                    <div class="segment">
                        <button v-for="section in ['ingredients', 'tools', 'glasses'] as const" :key="section" type="button" :aria-pressed="tab === section" @click="tab = section">
                            {{ t("learn." + section) }}
                        </button>
                    </div>
                    <MaterialList
                        v-if="tab === 'ingredients'"
                        :materials="workspace.materials"
                        :selected="bar.selected?.id"
                        :featured="reference"
                        :disabled="bar.busy || finished"
                        @choose="chooseMaterial"
                    />
                    <div v-else-if="tab === 'tools'" class="scroll gear-list">
                        <button
                            v-for="tool in tools"
                            :key="tool.model"
                            type="button"
                            :aria-pressed="bar.tool === tool.model"
                            :disabled="bar.busy || finished"
                            @click="chooseTool(tool.model)"
                        >
                            {{ itemName(tool) }}
                        </button>
                    </div>
                    <div v-else class="scroll gear-list">
                        <button
                            v-for="g in glassModels"
                            :key="g.model"
                            type="button"
                            :disabled="bar.busy || finished || bar.guided"
                            :aria-pressed="bar.glass === g.model"
                            @click="bar.changeGlass(g.model)"
                        >
                            {{ itemName(g) }}<small>{{ g.capacity }} ml</small>
                        </button>
                    </div>
                    <div class="tray-info">
                        <span>{{ itemName(activeGlass) }} · {{ activeGlass.capacity }} ml</span>
                        <small>{{ itemName(toolOf(bar.tool)) }}</small>
                    </div>
                </aside>
                <aside v-show="showReview" class="sheet review stack scroll">
                    <div class="spread">
                        <h3>{{ itemName(activeGlass) }}</h3>
                        <span class="label">{{ activeGlass.capacity }} ml</span>
                    </div>
                    <div id="review-dock" class="stack"></div>
                </aside>
                <div class="counter">
                    <div class="scene-shell">
                        <BarScene
                            ref="scene"
                            :vessels="bar.scene"
                            :target="bar.target"
                            :glass="bar.glass"
                            :tool="bar.tool"
                            :bottle="bar.currentBottle"
                            :ice="bar.ice"
                            :garnish="bar.garnish"
                            :cue="bar.cue"
                            :mode="rendering"
                            :view="view"
                            :finished="finished"
                            :volume="muted ? 0 : audio"
                            @pick="pick"
                            @drop="bar.drop"
                            @pour="bar.pour"
                            @done="bar.done"
                            @mode="actual = $event"
                        />
                        <div class="view-tools">
                            <button v-for="key in ['front', 'top', 'close'] as const" :key="key" type="button" :aria-pressed="view === key" @click="view = key">
                                {{ t("bench.view." + key) }}
                            </button>
                            <button type="button" :aria-label="t(expanded ? 'bench.collapse' : 'bench.expand')" @click="expanded = !expanded">{{ expanded ? "↙" : "⛶" }}</button>
                        </div>
                        <div class="sound-tools">
                            <select v-model="rendering" :aria-label="t('bench.rendering')">
                                <option value="auto">{{ t("bench.auto") }}</option>
                                <option value="simple">{{ t("bench.simple") }}</option>
                                <option value="3d">3D</option>
                            </select>
                            <button type="button" :aria-pressed="muted" @click="muted = !muted">{{ t(muted ? "bench.unmute" : "bench.mute") }}</button>
                            <Teleport defer to="#audio-dock" :disabled="!phone">
                                <label class="sound-level">
                                    <span v-if="phone">{{ t("bench.volume") }}</span>
                                    <input v-model.number="audio" type="range" min="0" max="1" step=".01" :aria-label="t('bench.volume')" @input="muted = false" />
                                </label>
                            </Teleport>
                        </div>
                    </div>
                    <div id="guide-dock"></div>
                    <div class="counter-panel stack-sm">
                        <div class="cup-strip" :aria-label="t('bench.chooseTarget')">
                            <button
                                v-for="id in vessels"
                                :key="id"
                                type="button"
                                :data-vessel="id"
                                :aria-description="iceLabel(id)"
                                :title="iceLabel(id)"
                                :aria-pressed="id === bar.target"
                                :disabled="bar.busy || finished"
                                @click="pick(id)"
                            >
                                <svg
                                    v-if="displayed[id].iceMl"
                                    class="ice-mark"
                                    viewBox="0 0 16 16"
                                    width="13"
                                    height="13"
                                    fill="none"
                                    stroke="currentColor"
                                    stroke-width="1.6"
                                    aria-hidden="true"
                                >
                                    <path d="m8 1 6 3.5v7L8 15l-6-3.5v-7Z M2 4.5 8 8l6-3.5 M8 8v7" />
                                </svg>
                                {{ t("bench.vessel." + id) }} <span>{{ fmt(displayed[id].ml) }} ml</span>
                            </button>
                        </div>
                        <BarControls v-if="!finished" ref="stage" />
                        <div v-else class="spread">
                            <h2>{{ t("bench.complete") }}</h2>
                            <div class="row">
                                <button type="button" class="control" @click="toLab">{{ t("bench.transferLab") }}</button>
                                <button v-if="write" type="button" class="cta" data-testid="save-mix" :disabled="bar.busy || takingPhoto" @click="save">
                                    {{ t(bar.recipe ? "lab.variant" : "lab.save") }}
                                </button>
                            </div>
                        </div>
                        <template v-if="finished">
                            <small v-for="id in remainingIce" :key="id" class="remaining-ice">{{ t("bench.vessel." + id) }} · {{ iceLabel(id) }}</small>
                        </template>
                        <div class="feedback spread">
                            <span :class="{ warn: bar.warning }" role="status">{{
                                bar.animating
                                    ? t("bench.performing", { action: t("bench.action." + bar.cue!.action) })
                                    : finished
                                      ? t("bench.review")
                                      : bar.message || t("bench." + bar.mode + "Help")
                            }}</span>
                            <div class="row">
                                <button
                                    type="button"
                                    class="text-btn"
                                    :disabled="!bar.hasWork || bar.busy"
                                    @click="
                                        saving = undefined;
                                        bar.undo();
                                    "
                                >
                                    ↶ {{ t(bar.guided ? "bench.previous" : "bench.undo") }}
                                </button>
                                <button v-if="bar.canRedo" type="button" class="text-btn" :disabled="bar.busy" @click="bar.redo">↷ {{ t("bench.redo") }}</button>
                                <button type="button" class="text-btn" @click="restart">{{ t("bench.reset") }}</button>
                            </div>
                        </div>
                        <div id="audio-dock"></div>
                    </div>
                </div>
                <aside class="sheet inspector stack scroll">
                    <template v-if="bar.recipe">
                        <div class="stack-sm">
                            <div><span class="level">{{ t("learn.d" + bar.recipe.difficulty) }}</span></div>
                            <h2>{{ name(bar.recipe) }}</h2>
                            <small v-if="!bar.recipe.glass">{{ t("bench.noGlass", { glass: itemName(activeGlass) }) }}</small>
                            <small v-else-if="glassChanged && bar.guided">{{ t("bench.switched", { glass: name(bar.recipe.glass), chosen: itemName(activeGlass) }) }}</small>
                        </div>
                        <Teleport defer to="#guide-dock" :disabled="!compact && !expanded">
                            <div v-if="bar.step" class="current-step stack-sm" aria-live="polite">
                                <div class="spread">
                                    <strong>{{ t("bench.currentStep", { n: bar.step.step, total: bar.recipe.steps.length }) }}</strong>
                                    <small v-if="bar.step.optional">{{ t("learn.optional") }}</small>
                                </div>
                                <progress :value="bar.step.step - 1" :max="bar.recipe.steps.length"></progress>
                                <small class="warn" v-if="bar.expected?.approximateGarnish">{{ t("bench.roughGarnish") }}</small>
                                <p data-testid="next-step">{{ zh ? bar.step.description_zh : bar.describe(bar.expected!) }}</p>
                                <small v-if="bar.step.tool"
                                    >{{ bar.expected?.tool ? itemName(toolOf(bar.expected.tool)) : bar.step.tool }} → {{ t("bench.vessel." + bar.step.target) }}</small
                                >
                                <small v-if="bar.expected?.ice && bar.expected.iceMl && (zh || bar.expected.part)">
                                    {{ t("bench.iceEstimate", { kind: t("bench.ice." + bar.expected.ice), ml: fmt(bar.expected.iceMl) }) }}
                                </small>
                                <small v-if="bar.expected?.float && !bar.scene.glass.ml" class="warn">{{ t("bench.layerOrder") }}</small>
                                <small v-if="bar.step.caution">{{ caution(bar.step, bar.recipe) }}</small>
                                <small v-if="bar.expected?.part && !bar.expected.part.ml">{{ t("bench.partial") }}</small>
                                <small v-if="bar.expected?.part?.ml && isTopUp(bar.expected.part.units)">{{ t("bench.estimateTop") }}</small>
                                <small v-if="bar.expected?.part?.ml && bar.expected.part.units === 'part'">{{ t("bench.portion") }}</small>
                                <button v-if="bar.hasWork" type="button" class="text-btn" :disabled="bar.busy" @click="bar.retry">{{ t("bench.again") }}</button>
                            </div>
                        </Teleport>
                        <button v-if="!finished" type="button" class="text-btn" @click="showRecipe = !showRecipe">{{ t(showRecipe ? "bench.hide" : "bench.recipeRead") }}</button>
                        <Teleport defer to="#review-dock" :disabled="!showReview">
                            <div v-if="showRecipe || finished" class="recipe-info stack-sm">
                                <h4>{{ t("bench.compare") }}</h4>
                                <div v-for="row in comparison" :key="row.id" class="compare-row">
                                    <span>{{ name(bar.stock.get(row.id)!) }}</span>
                                    <strong :class="{ match: row.match }">{{ row.actual }} / {{ row.expected }}</strong>
                                </div>
                                <p v-if="!finished" class="prose">{{ text(bar.recipe, "instructions") }}</p>
                                <p v-if="zh && bar.recipe.zh?.tip" class="callout">{{ bar.recipe.zh.tip }}</p>
                                <p v-if="bar.recipe.garnish">{{ text(bar.recipe, "garnish") }}</p>
                            </div>
                        </Teleport>
                        <details v-if="bar.recipe.simulation !== 'guided' || bar.recipe.steps_stale" class="caveat">
                            <summary>{{ t("bench.unsupported") }}</summary>
                            <p v-for="n in notices(bar.recipe)" :key="n">{{ n }}</p>
                            <p class="prose">{{ text(bar.recipe, "instructions") }}</p>
                        </details>
                        <hr class="line" />
                    </template>
                    <div class="spread">
                        <h3>{{ t(finished ? "bench.stats" : bar.animating ? "bench.projected" : "bench.current") }}</h3>
                        <span class="label">{{ t("bench.vessel." + bar.target) }}</span>
                    </div>
                    <div class="current-items">
                        <p v-if="!bar.cup.layers.length" class="hint">{{ iceLabel(bar.target) || t("bench.noContents") }}</p>
                        <div v-for="(p, n) in contents(bar.cup)" :key="n" class="compare-row">
                            <span>{{ name(bar.stock.get(p.id)!) }}</span
                            ><strong>{{ qty(p) }}</strong>
                        </div>
                    </div>
                    <div class="sheet stack-sm" v-if="finished && companion.length">
                        <b>{{ t("bench.separate") }}</b>
                        <span v-for="(part, i) in companion" :key="i">{{ name(bar.stock.get(part.id)!) }} · {{ qty(part) }}</span>
                        <small>{{ t("bench.separateHint") }} · {{ sideStats.abv === null ? "—" : sideStats.abv + "% ABV" }}</small>
                    </div>
                    <small v-if="finished && bar.jobs.some((j) => j.approximateGarnish)" class="warn">{{ t("bench.roughGarnish") }}</small>
                    <small v-if="finished && unserved" class="warn">{{ t("bench.ingredientsLeft") }}</small>
                    <MixStats :stats="stats" :stock="bar.stock" :capacity="bar.cup.capacity" :currency="currency" :ice="iceVolume(bar.cup.ice)" :compact="!finished" />
                    <div class="spread small-info">
                        <small>{{ t("bench.temperature") }} {{ bar.cup.temperature.toFixed(1) }} °C</small>
                        <small>{{ t("bench.iceVolume") }} {{ fmt(iceVolume(bar.cup.ice)) }} ml</small>
                        <small v-if="displayed[bar.target].iceMix">{{ iceLabel(bar.target) }}</small>
                        <small v-if="bar.cup.layers.length > 1">{{ t("bench.layerCount") }} {{ bar.cup.layers.length }}</small>
                        <small v-if="bar.cup.chilled">{{ t("bench.chilled") }}</small>
                    </div>
                    <small v-if="actual === 'simple' && rendering !== 'simple'">{{ t("bench.usingSimple") }}</small>
                    <small>{{ t("bench.tempTip") }}</small>
                    <button v-if="!finished && bar.state.cups.glass.layers.length" :disabled="bar.busy" type="button" class="control" @click="toLab">
                        {{ t("bench.transferLab") }}
                    </button>
                    <Teleport defer to="#review-dock" :disabled="!showReview">
                        <details v-if="last" :open="finished" class="log">
                            <summary>{{ t("bench.log") }} · {{ bar.jobs.length }}</summary>
                            <ol>
                                <li v-for="(job, i) in bar.jobs" :key="i">{{ bar.describe(job) }}</li>
                            </ol>
                        </details>
                    </Teleport>
                    <details v-if="!finished">
                        <summary>{{ t("bench.controls") }}</summary>
                        <small>{{ t("bench.dropHelp") }}</small>
                    </details>
                </aside>
            </div>
            <div v-if="saving" ref="form">
                <SaveMix
                    :workspace="workspace"
                    :mix="saving"
                    :photo="photo"
                    :parent="bar.recipe"
                    @close="saving = undefined"
                    @saved="(id) => router.push({ name: 'cocktails.show', params: { id } })"
                />
            </div>
        </template>
    </main>
</template>

<style scoped>
@import "@/simulation/studio.css";
</style>
