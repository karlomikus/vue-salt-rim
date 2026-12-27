import { iceAmount, iceVolume } from "./ice";
import factors from "@catalog/units.json";
import gear from "@catalog/gear.json";
import { garnishModels } from "./garnish";
import type { GlassId, ToolId, VesselId } from "../rendering/types";
import { apply, setup, volume, type Job } from "./engine";
import { dose, type Dose, type Formula, type Inventory, type Method, type Step } from "./recipe";

export const glassModels = Object.entries(gear.glasses).map(([en, data]) => ({ en, ...data, model: data.model as GlassId }));
export const tools = Object.entries(gear.utensils).map(([en, data]) => ({ en, ...data, model: data.model as ToolId }));
export const glassOf = (id: GlassId) => glassModels.find((g) => g.model === id)!;
export const toolOf = (id: ToolId) => tools.find((t) => t.model === id)!;
export const toolFor = (name: string | null) => tools.find((t) => t.en === name)?.model;
export const glassFor = (d: Formula) => (d.glass?.zh?.model as GlassId) || "highball";

// A light finishing stir in a built drink uses the bar's Build setting. A separate
// stirring glass is a different technique, even when the serving glass is the same.
export function methodForAction(job: Job, recipeMethod?: Method | null) {
    if (job.action === "stir" && job.to === "glass" && recipeMethod?.zh?.model === "build") return "build";
    return job.action === "dryShake" ? "shake" : job.action;
}

export function jobFor(d: Formula, index: number): Job {
    const s = d.steps[index]!;
    const { action, target: to } = s;
    const row = s.ingredient_id ? d.ingredients?.find((r) => r.ingredient.id === s.ingredient_id && r.amount === s.amount && r.units === s.units) : undefined;
    const part = s.ingredient_id
        ? {
              ...dose(s.ingredient_id, s.amount!, s.units!),
              amountMax: s.amount_max,
              optional: s.optional,
              unspecified: s.amount === 0,
              note: row?.note,
              specified: row?.is_specified,
              alternatives: row?.substitutes,
          }
        : undefined;
    const job: Job = { action, to, from: s.source ?? undefined, part, seconds: s.duration ?? undefined, tool: toolFor(s.tool) };
    // Some recipes finish by straining a prepared base over another drink.
    if (job.from && job.from !== "jigger" && to === "glass" && d.techniques.includes("layer") && !d.steps.some((row) => row.action === "layer")) job.float = true;
    if (action === "transfer" && to === "shaker" && d.steps[index + 1]?.action === "dryShake") job.drainIce = true;
    if (action === "ice") {
        job.ice = s.ice_kind ?? (s.tool === "Ice scoop" || /碎冰/.test(s.description_zh) ? "crushed" : "cube");
        job.iceMl = s.ice_ml ?? iceAmount(job.ice);
        if (part) {
            // Solid ice counts toward displacement, never a second time as liquid.
            job.iceMl = part.ml || (part.units === "cup" ? part.amount * 8 * factors.oz : iceAmount(job.ice));
            part.ml = 0;
        }
    }
    if (action === "rim") {
        job.rim = /糖|sugar/i.test(s.description_zh) ? "sugar" : "salt";
        if (/半圈|半边|一半|half/i.test([s.description_zh, d.instructions, d.garnish, d.zh?.garnish].join(" "))) job.rimFraction = 0.5;
    }
    if (action === "express" || action === "garnish") {
        const express = action === "express";
        const specified = garnishModels(s.description_zh, express);
        const [primary, ...extra] = specified.length ? specified : garnishModels(d.garnish ?? "", express);
        job.garnish = primary ?? "twist";
        if (!express && extra.length) job.extraGarnish = extra;
        if (!primary) job.approximateGarnish = true;
    }
    if (d.method && methodForAction(job, d.method) === d.method.zh?.model) job.dilution = d.method.dilution_percentage;
    return job;
}

export function replay(d: Formula, stock: Inventory, capacity: number, end = d.steps.length) {
    let bench = setup(capacity);
    const history: { job: Job; state: typeof bench }[] = [];
    const issues: { index: number; issue: string; ml?: number }[] = [];
    for (let index = 0; index < end; index++) {
        const job = jobFor(d, index);
        const result = apply(bench, job, stock);
        if (!result.state) {
            issues.push({ index, issue: result.issue });
            continue;
        }
        bench = result.state;
        history.push({ job, state: bench });
        if (result.overflow) issues.push({ index, issue: "overflow", ml: result.overflow });
    }
    return { bench, issues, history };
}

export function fittedGlass(d: Formula, stock: Inventory) {
    const original = glassOf(glassFor(d));
    const { bench } = replay(d, stock, 100000);
    const fill = volume(bench.cups.glass) + iceVolume(bench.cups.glass.ice);
    if (fill <= original.capacity) return original;
    const candidates: GlassId[] = ["coupe", "rocks", "highball", "double-rocks", "collins", "wine", "glass-mug", "hurricane", "punch-bowl"];
    return candidates.map(glassOf).find((g) => g.capacity >= fill) ?? original;
}

export function vesselOf(model: ToolId): VesselId | undefined {
    if (model === "blender" || model === "mixing" || model === "jigger") return model;
    if (["boston", "cobbler", "french"].includes(model)) return "shaker";
}

export function adjustDose(part: Dose, amount: number, units = part.units) {
    return { ...part, ...dose(part.id, amount, units), amountMax: null, unspecified: false };
}

export function addStep(steps: Step[], action: Step["action"], target: VesselId, text: string, part?: Dose, tool: string | null = null, source: VesselId | null = null) {
    steps.push({
        step: steps.length + 1,
        action,
        target,
        source,
        tool,
        description_zh: text,
        ingredient_id: part?.id ?? null,
        amount: part?.amount ?? null,
        units: part?.units ?? null,
        amount_max: part?.amountMax ?? null,
        duration: null,
        caution: null,
        optional: part?.optional ?? false,
        alternatives: [],
    });
}
