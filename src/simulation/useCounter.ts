import { computed, onBeforeUnmount, ref, shallowRef, type ShallowRef, type InjectionKey, type ShallowUnwrapRef } from "vue";
import { useEventListener, usePreferredReducedMotion } from "@vueuse/core";
import { pourLeadMs } from "./rendering/motion";
import { iceVolume } from "./core/ice";
import { mergePours, recordSteps } from "./core/recording";
import { citrus } from "./core/garnish";
import { useBarLanguage } from "@/composables/useBarLanguage";
import {
    apply,
    cueFor,
    setup,
    preparedDrink,
    aggregate,
    contents,
    dilution,
    volume,
    space,
    moving,
    dispensing,
    pourMlPerSecond,
    mixing,
    viewAll,
    type Bench,
    type Job,
    type Rim,
} from "./core/engine";
import { fittedGlass, glassOf, jobFor, methodForAction, replay, toolOf, vesselOf } from "./core/plan";
import { bottle, dose, fmt, resized, portionFor, companion, type Formula, type Material } from "./core/recipe";
import type { Mode, Mix, Workspace } from "./useWorkshop";
import type { Cue, IceKind, GarnishId, GlassId, ToolId, VesselId, SceneItem } from "./rendering/types";

export const counterKey: InjectionKey<ShallowUnwrapRef<ReturnType<typeof useCounter>>> = Symbol("counter");

interface Frame {
    state: Bench;
    index: number;
    partial: number;
    job?: Job;
    glass: GlassId;
}

interface Run {
    start: Frame;
    destination: VesselId;
    job: Job;
    startsAt: number;
    amount: number;
}

const firstFrame = (glass: GlassId): Frame => ({ state: setup(glassOf(glass).capacity), index: 0, partial: 0, glass });

export function useCounter(data: ShallowRef<Workspace | undefined>) {
    const { t, gearCopy, name, qty, separator } = useBarLanguage();
    const reducedMotion = usePreferredReducedMotion();
    const mode = ref<Mode>("free");
    const recipe = shallowRef<Formula | null>(null);
    const base = shallowRef<Mix>();
    const frame = shallowRef(firstFrame("rocks"));
    const state = computed(() => frame.value.state);
    const glass = computed(() => frame.value.glass);
    const stock = computed(() => data.value!.stock);
    const scene = computed(() => viewAll(state.value, stock.value));
    const target = ref<VesselId>("glass");
    const source = ref<VesselId>("jigger");
    const selected = shallowRef<Material>();
    const currentBottle = computed(() => {
        const m = selected.value;
        if (!m) return;
        const usedMl = Object.values(state.value.cups)
            .flatMap(contents)
            .filter((p) => p.id === m.id)
            .reduce((ml, p) => ml + p.ml, 0);
        return { ...bottle(m, name(m)), usedMl };
    });
    const tool = ref<ToolId>("jigger");
    const garnish = ref<GarnishId>("lime");
    const rim = ref<Rim>("salt");
    const ice = ref<IceKind>("cube");
    const amount = ref(30);
    const units = ref("ml");
    const cue = shallowRef<Cue>();
    const live = ref(false);
    const message = ref("");
    const warning = ref(false);
    const busy = computed(() => !!cue.value);
    const guided = computed(() => mode.value === "guide" && !!recipe.value);
    // Discrete actions commit atomically. Keep the tutorial on the current
    // instruction until the scene finishes showing it, including slow devices.
    const animating = computed(() => !!cue.value && !cue.value.live && !cue.value.demo && cue.value.action !== "finish");
    const step = computed(() => (guided.value ? recipe.value?.steps[frame.value.index - Number(animating.value)] : undefined));
    const expected = computed(() => {
        if (!step.value) return;
        if (animating.value) return frame.value.job;
        const job = jobFor(recipe.value!, frame.value.index);
        if (job.part && frame.value.partial) job.part = resized(job.part, 1 - frame.value.partial / job.part.ml);
        return job;
    });
    const cup = computed(() => state.value.cups[target.value]);
    const undoStack = shallowRef<Frame[]>([]);
    const redoStack = shallowRef<Frame[]>([]);
    const frames = computed(() => [...undoStack.value, frame.value]);
    const jobs = computed(() => frames.value.flatMap((f) => (f.job ? [f.job] : [])));
    const inputParts = computed(() => aggregate([...(base.value?.parts ?? []), ...jobs.value.flatMap((j) => (j.part ? [j.part] : []))]));
    const separate = computed(() => (recipe.value && companion(recipe.value).length > 0) || !!base.value?.parts.some((p) => p.separate));
    const hasWork = computed(() => undoStack.value.length > 0);
    const canRedo = computed(() => redoStack.value.length > 0);
    let sequence = 0;
    let active: Run | undefined;
    let raf = 0;

    function status(text = "", warn = false) {
        message.value = text;
        warning.value = warn;
    }
    function select(m: Material) {
        selected.value = m;
        const part = portionFor(m);
        units.value = part.units;
        amount.value = part.amount;
    }
    function prep() {
        const job = expected.value;
        if (!job) return;
        target.value = job.to;
        if (job.from) source.value = job.from;
        if (job.tool) tool.value = job.tool;
        if (job.garnish) garnish.value = job.garnish;
        if (job.rim) rim.value = job.rim;
        if (job.ice) ice.value = job.ice;
        if (job.part) {
            selected.value = stock.value.get(job.part.id);
            amount.value = job.part.amount;
            units.value = job.part.units;
        }
    }
    function start(d: Formula | null, how: Mode, draft?: Mix, preferredGlass?: GlassId) {
        cancelRun();
        mode.value = how;
        recipe.value = d;
        const vessel = preferredGlass ?? draft?.glass ?? (d ? fittedGlass(d, stock.value).model : "rocks");
        const initial = firstFrame(vessel);
        base.value = draft;
        if (draft) {
            const v =
                draft.vessel ??
                preparedDrink(
                    initial.state.cups.glass.capacity,
                    draft.parts.filter((p) => !p.separate),
                    draft.water,
                    stock.value,
                    draft.method?.zh?.model === "layer",
                );
            if (volume(v) + iceVolume(v.ice) > v.capacity) initial.glass = "punch-bowl";
            const side = draft.parts.filter((p) => p.separate);
            if (side.length) initial.state.cups.mixing = preparedDrink(initial.state.cups.mixing.capacity, side, 0, stock.value, false);
            initial.state.cups.glass = { ...v, capacity: glassOf(initial.glass).capacity };
        }
        frame.value = initial;
        undoStack.value = [];
        redoStack.value = [];
        cue.value = undefined;
        target.value = "glass";
        source.value = "jigger";
        tool.value = draft?.tools[0] ?? "jigger";
        ice.value = "cube";
        garnish.value = "lime";
        rim.value = "salt";
        const firstId = draft?.parts[0]?.id ?? d?.ingredients?.[0]?.ingredient.id;
        const first = (firstId && stock.value.get(firstId)) || data.value!.materials.find((m) => m.catalog_id === "gin") || data.value!.materials[0];
        if (first) select(first);
        status(draft ? t(initial.glass !== vessel ? "bench.batchLoaded" : "bench.draftLoaded") : "");
        prep();
    }
    function record(next: Frame, previous = frame.value) {
        undoStack.value = [...undoStack.value, previous];
        redoStack.value = [];
        frame.value = next;
    }
    // Course and recipe deep links seed the same undoable history as the
    // demonstration. The URL only selects a step, never ingredients or amounts.
    function practiceFrom(n: number) {
        const drink = recipe.value;
        if (!guided.value || !drink || !Number.isInteger(n) || n <= 1 || n > drink.steps.length) return;
        const { history, issues } = replay(drink, stock.value, state.value.cups.glass.capacity, n - 1);
        if (issues.length) return status(t("learn.errorStep", { n: issues[0]!.index + 1 }), true);
        for (const [i, { state, job }] of history.entries()) {
            record({ ...frame.value, index: i + 1, state, job });
        }
        prep();
        status(t("bench.preparedUntil", { n: n - 1 }));
    }
    function undo() {
        cancelRun();
        const previous = undoStack.value.at(-1);
        if (!previous) return;
        redoStack.value = [...redoStack.value, frame.value];
        undoStack.value = undoStack.value.slice(0, -1);
        frame.value = previous;
        cue.value = undefined;
        status();
        prep();
    }
    function redo() {
        const next = redoStack.value.at(-1);
        if (!next || busy.value) return;
        undoStack.value = [...undoStack.value, frame.value];
        redoStack.value = redoStack.value.slice(0, -1);
        frame.value = next;
        status();
        prep();
    }
    function retry() {
        const i = frame.value.index;
        if (!frame.value.partial) undo();
        while (frame.value.partial && frame.value.index <= i) undo();
        prep();
    }
    function changeGlass(id: GlassId) {
        const capacity = glassOf(id).capacity;
        const serving = state.value.cups.glass;
        if (capacity < volume(serving) + iceVolume(serving.ice)) return status(t("bench.issue.full"), true);
        const cups = { ...state.value.cups, glass: { ...serving, capacity } };
        record({ ...frame.value, job: undefined, glass: id, state: { ...state.value, cups } });
        status();
    }
    function skip() {
        if (!step.value?.optional || frame.value.partial || busy.value) return;
        const next = recipe.value?.steps[frame.value.index + 1];
        const advance = step.value.action === "measure" && next?.source === "jigger" ? 2 : 1;
        record({ ...frame.value, job: undefined, index: frame.value.index + advance });
        prep();
        status();
    }
    function animate(job: Job, opts: Partial<Cue> = {}) {
        const next = cueFor(job, ++sequence);
        if (next) cue.value = { ...next, ...opts };
    }
    function done(id: number) {
        if (cue.value?.id !== id || live.value) return;
        cue.value = undefined;
        prep();
    }
    function demo() {
        const job = expected.value;
        if (busy.value || !job) return;
        const result = apply(state.value, job, stock.value);
        if (!result.state) return status(t("bench.issue." + result.issue), true);
        prep();
        animate(job, { demo: viewAll(result.state, stock.value), overflow: result.overflow });
    }
    function check(job: Job) {
        const next = expected.value;
        if (!next) return true;
        const ok = next.action === job.action && next.to === job.to && next.from === job.from && next.part?.id === job.part?.id;
        if (!ok) status(t("bench.aim"), true);
        return ok;
    }
    function afterMeasure(destination: VesselId) {
        source.value = "jigger";
        target.value = destination === "jigger" ? "glass" : destination;
    }
    function methodFor(job: Job) {
        const preferred = recipe.value?.method ?? base.value?.method;
        const method = methodForAction(job, preferred);
        return preferred?.zh?.model === method ? preferred : data.value!.methods.find((m) => m.zh?.model === method);
    }
    function withDilution(job: Job) {
        if (guided.value || !mixing.includes(job.action)) return job;
        return { ...job, dilution: methodFor(job)?.dilution_percentage };
    }
    function execute(job: Job) {
        if (busy.value || !check(job)) return;
        job = withDilution(job);
        const result = apply(state.value, job, stock.value);
        if (!result.state) return status(t("bench.issue." + result.issue), true);
        if (!guided.value && job.action === "measure") afterMeasure(target.value);
        else target.value = job.to;
        if (job.tool) tool.value = job.tool;
        const actual =
            job.action === "ice" ? { ...job, iceMl: result.moved } : result.overflow && job.part?.ml ? { ...job, part: resized(job.part, result.moved / job.part.ml) } : job;
        record({ ...frame.value, state: result.state, job: actual, index: frame.value.index + Number(guided.value), partial: 0 });
        if (result.overflow) status(t("bench.spill", { ml: result.overflow }), true);
        else status(t("bench.added", { action: t("bench.action." + job.action) }));
        animate(job, { overflow: result.overflow });
        if (!cue.value) prep();
    }
    function manual(action: Job["action"], to = target.value, from?: VesselId, toolId?: ToolId) {
        const job: Job = { action, to, tool: toolId };
        if (dispensing.includes(action) && selected.value) job.part = dose(selected.value.id, amount.value, units.value);
        if (moving.includes(action)) job.from = from ?? source.value;
        if (action === "ice") job.ice = ice.value;
        if (action === "rim") job.rim = rim.value;
        if (action === "garnish" || action === "express") job.garnish = garnish.value;
        if (action === "express" && !citrus.includes(garnish.value)) return status(t("bench.pickCitrus"), true);
        if (!check(job)) return;
        execute(expected.value ?? job);
    }
    function drop(from: SceneItem, to: VesselId) {
        if (from === "bottle") return;
        if (from === "ice" || from === "garnish") return manual(from, to, undefined, from === "ice" ? "tongs" : "tweezers");
        if (from === "tool") {
            if (tool.value === "press" && currentBottle.value?.kind === "juice") return manual(to === "jigger" ? "measure" : "pour", to, undefined, "press");
            // The loose tool on the mat is the bar spoon while a vessel is selected.
            if (vesselOf(tool.value)) return manual("stir", to, undefined, "spoon");
            const byTool: Partial<Record<ToolId, Job["action"]>> = {
                spoon: "stir",
                muddler: "muddle",
                peeler: "express",
                pick: "garnish",
                tweezers: "garnish",
                scoop: "ice",
                tongs: "ice",
                hawthorne: "strain",
                julep: "strain",
                fine: "doubleStrain",
                blender: "blend",
            };
            if (expected.value?.tool === tool.value && expected.value.to === to) return execute(expected.value);
            const chosen = byTool[tool.value];
            if (chosen) return manual(chosen, to, undefined, tool.value);
            const selected = gearCopy(toolOf(tool.value).en);
            return status(selected.name + " · " + selected.usage);
        }
        const move = expected.value?.from === from ? expected.value.action : "transfer";
        manual(move, to, from, from === "jigger" ? "jigger" : undefined);
    }
    function hold(job: Job) {
        if (busy.value || !check(job)) return;
        job = withDilution(job);
        const before = apply(state.value, job, stock.value);
        if (!before.state) return status(t("bench.issue." + before.issue), true);
        if (job.part && !job.part.ml) return execute(job);
        const lead = job.part ? pourLeadMs(reducedMotion.value === "reduce") : 0;
        active = { job, start: frame.value, destination: target.value, startsAt: performance.now() + lead, amount: 0 };
        target.value = job.to;
        if (job.tool) tool.value = job.tool;
        live.value = true;
        status();
        animate(job, { live: true });
        raf = requestAnimationFrame(tick);
    }
    function pour(to: VesselId | null) {
        if (!to) return stop();
        if (active && active.job.to !== to) stop();
        if (busy.value || !selected.value) return;
        const job = expected.value;
        if (job) {
            if (job.to !== to || !dispensing.includes(job.action) || selected.value.id !== job.part?.id) return status(t("bench.aim"), true);
            hold(job);
        } else {
            if (currentBottle.value?.kind === "solid") return status(t("bench.solidHint"), true);
            hold({ action: to === "jigger" ? "measure" : "pour", to, part: dose(selected.value.id, 1, "ml"), tool: to === "jigger" ? "jigger" : undefined });
        }
    }
    function tick(now: number) {
        const r = active;
        if (!r) return;
        if (now <= r.startsAt) {
            raf = requestAnimationFrame(tick);
            return;
        }
        const elapsed = (now - r.startsAt) / 1000;
        const job = { ...r.job };
        let end = false;
        if (job.part) {
            const available = space(r.start.state.cups[job.to]);
            const max = guided.value ? Math.min(job.part.ml, available) : available;
            r.amount = Math.min(max, pourMlPerSecond * elapsed);
            end = r.amount >= max;
            job.part = guided.value ? resized(job.part, r.amount / job.part.ml) : dose(job.part.id, r.amount, "ml");
        } else job.seconds = elapsed;
        const result = apply(r.start.state, job, stock.value);
        if (result.state) frame.value = { ...r.start, state: result.state, job };
        if (end) {
            stop();
            status(guided.value ? t("bench.calibrate") : t("bench.issue.full"), !guided.value);
        } else raf = requestAnimationFrame(tick);
    }
    function stop() {
        const r = active;
        if (!r) return;
        cancelAnimationFrame(raf);
        active = undefined;
        live.value = false;
        cue.value = undefined;
        if (frame.value === r.start) {
            target.value = r.destination;
            return;
        }
        if (!guided.value && r.job.action === "measure") afterMeasure(r.destination);
        const partial = guided.value && r.job.part && r.job.part.ml - r.amount > 0.001;
        record({ ...frame.value, index: r.start.index + Number(guided.value && !partial), partial: partial ? r.start.partial + r.amount : 0 }, r.start);
        status(
            partial
                ? t("bench.remaining", { ml: fmt(r.job.part!.ml - r.amount) })
                : r.amount
                  ? t("bench.accept", { ml: fmt(r.amount) })
                  : t("bench.added", { action: t("bench.action." + r.job.action) }),
        );
        prep();
    }
    function cancelRun() {
        if (active) frame.value = active.start;
        cancelAnimationFrame(raf);
        active = undefined;
        live.value = false;
        cue.value = undefined;
    }
    function describe(j: Job) {
        const label = t("bench.action." + j.action);
        let body = "";
        if (j.part) body = name(stock.value.get(j.part.id)!) + " " + qty(j.part);
        else if (j.ice) {
            const kind = t("bench.ice." + j.ice);
            body = j.iceMl ? t("bench.iceEstimate", { kind, ml: fmt(j.iceMl) }) : kind;
        } else if (j.garnish) body = [j.garnish, ...(j.extraGarnish ?? [])].map((g) => t("bench.garnish." + g)).join(separator.value);
        else if (j.rim) body = t("bench." + j.rim);
        const from = j.from ? t("bench.vessel." + j.from) + " → " : "";
        return [label, body, from + t("bench.vessel." + j.to), j.seconds ? fmt(j.seconds) + " s" : ""].filter(Boolean).join(" · ");
    }
    function exportMix(): Mix {
        const v = state.value.cups.glass;
        const prior = base.value;
        const process = mergePours(jobs.value.filter((j) => j.action !== "finish"));
        const method = [...process].reverse().find((j) => mixing.includes(j.action) || j.action === "layer");
        const preferred = guided.value ? recipe.value?.method : prior?.method;
        const chosen = preferred && (!method || guided.value) ? preferred : method ? methodFor(method) : data.value!.methods.find((m) => m.zh?.model === "build");
        const utensils = [...new Set([...(prior?.tools ?? []), ...process.flatMap((j) => (j.tool ? [j.tool] : []))])];
        const additions = process
            .filter((j) => j.action === "garnish" || j.action === "express" || j.action === "rim")
            .map((j) =>
                j.rim
                    ? t("bench." + j.rim)
                    : [j.action === "express" ? t("bench.action.express") : "", [j.garnish!, ...(j.extraGarnish ?? [])].map((g) => t("bench.garnish." + g)).join(separator.value)]
                          .join("")
                          .trim(),
            );
        const prepared = prior?.instructions || (prior ? t("bench.prepared", { list: prior.parts.map((p) => name(stock.value.get(p.id)!) + " " + qty(p)).join(separator.value) }) : "");
        const side = separate.value ? aggregate(contents(state.value.cups.mixing)).map((p) => ({ ...p, separate: true })) : [];
        const parts = [...aggregate(contents(v)), ...side];
        const steps = prior ? (!process.length ? prior.steps : undefined) : recordSteps(process, parts, stock.value);
        return {
            parts,
            steps,
            glass: glass.value,
            water: dilution(v),
            tools: utensils,
            method: chosen ?? null,
            instructions: [prepared, ...process.map((j, i) => i + 1 + ". " + describe(j))].filter(Boolean).join("\n"),
            garnish: [prior?.garnish, ...additions].filter(Boolean).join(separator.value),
            vessel: v,
            name: prior?.name ?? "",
        };
    }
    useEventListener(window, "blur", stop);
    useEventListener(document, "visibilitychange", () => {
        if (document.hidden) stop();
    });
    onBeforeUnmount(cancelRun);
    return {
        mode,
        recipe,
        frame,
        state,
        glass,
        stock,
        scene,
        target,
        source,
        selected,
        currentBottle,
        tool,
        garnish,
        rim,
        ice,
        amount,
        units,
        cue,
        live,
        message,
        warning,
        busy,
        animating,
        guided,
        step,
        expected,
        cup,
        jobs,
        inputParts,
        separate,
        hasWork,
        canRedo,
        status,
        select,
        start,
        practiceFrom,
        undo,
        redo,
        retry,
        changeGlass,
        skip,
        done,
        demo,
        execute,
        manual,
        drop,
        pour,
        hold,
        stop,
        describe,
        exportMix,
    };
}
