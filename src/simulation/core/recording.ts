import zh from "@/locales/messages/zh-CN.json";
import terms from "@catalog/terms.json";
import { iceAmount } from "./ice";
import { aggregate, dispensing, type Job } from "./engine";
import { addStep, toolOf } from "./plan";
import { fmt, sparkling, type Dose, type Inventory, type Step } from "./recipe";
import type { Mix } from "../useWorkshop";

const labels = zh.bench;
const units: Record<string, string> = terms.units;
const amount = (n: number) => Number(n.toFixed(4));

function material(p: Dose, stock: Inventory) {
    const m = stock.get(p.id)!;
    const unit = units[p.units] ?? p.units;
    const value = p.amount ? amount(p.amount) + (p.amountMax ? "–" + amount(p.amountMax) : "") + " " + unit : "适量";
    return value + " " + (m.zh?.name || m.name);
}

function lineOf(s: Step, p: Dose, stock: Inventory) {
    const m = material(p, stock);
    if (s.action === "measure") return "用量酒器量取 " + m + "。";
    const action = s.action === "layer" ? "沿勺背缓缓加入" : s.action === "top" ? "沿杯壁缓缓加入" : "加入";
    return "向" + labels.vessel[s.target] + action + " " + m + "。";
}

function match(s: Step, part: Dose) {
    return (
        s.ingredient_id === part.id &&
        s.units === part.units &&
        amount(s.amount!) === amount(part.amount) &&
        s.optional === !!part.optional &&
        s.amount_max === (part.amountMax ?? null)
    );
}

// A recipe may add the same material twice. Link by occurrence, never by
// ingredient ID alone. Keep the original transfer sequence on quantity edits.
export function reviseSteps(mix: Mix, parts: Dose[], stock: Inventory): Step[] | undefined {
    if (!mix.steps || parts.length !== mix.parts.length) return;
    const unused = new Set(mix.parts.keys());
    const revised = mix.steps.map((step) => ({ ...step }));
    for (const [index, s] of revised.entries()) {
        if (s.ingredient_id === null) continue;
        const i = [...unused].find((k) => match(s, mix.parts[k]!));
        if (i === undefined) return;
        unused.delete(i);
        const old = mix.parts[i]!;
        const part = parts[i]!;
        if (old === part) continue;
        if (s.action === "measure" && (!part.ml || part.ml > 60)) return;
        // A sparkling replacement must never inherit a sealed shaking instruction.
        if (
            (s.target === "shaker" || s.target === "blender" || ["shaker", "blender"].includes(revised[index + 1]?.target ?? "")) &&
            sparkling(stock.get(part.id)!, part.note) &&
            revised.slice(index + 1).some((row) => ["shake", "dryShake", "blend"].includes(row.action))
        )
            return;
        s.ingredient_id = part.id;
        s.amount = amount(part.amount);
        s.amount_max = part.amountMax ?? null;
        s.units = part.units;
        s.optional = !!part.optional;
        s.description_zh = lineOf(s, part, stock);
        if (old.id !== part.id) {
            s.caution = null;
            s.alternatives = [];
        }
        if (s.action === "measure") {
            const move = revised[index + 1]!;
            move.description_zh = "将量好的原料倒入" + labels.vessel[move.target] + "。";
            move.optional = s.optional;
        }
    }
    if (!unused.size) return revised;
}

// Pausing the same dose does not create extra ingredients or a second jigger.
export function mergePours(jobs: Job[]) {
    const merged: Job[] = [];
    for (const job of jobs) {
        const last = merged.at(-1);
        if (job.part && last?.part && dispensing.includes(job.action) && last.action === job.action && last.to === job.to && last.tool === job.tool) {
            const combined = aggregate([last.part, job.part]);
            if (combined.length === 1) {
                merged[merged.length - 1] = { ...last, part: combined[0] };
                continue;
            }
        }
        merged.push(job);
    }
    return merged;
}

// Preserve a performance as executable steps only if it describes the exact
// saved ingredients. Pours into different vessels, spills, leftovers and arbitrary
// ice removal can require an edited recipe. Their full action log is retained.
export function recordSteps(jobs: Job[], parts: Dose[], stock: Inventory): Step[] | undefined {
    if (jobs.length >= 200) return;
    const steps: Step[] = [];
    const unused = new Set(parts.keys());
    for (const [index, j] of jobs.entries()) {
        if (j.action === "emptyIce") return;
        const measured = jobs[index - 1]?.action === "measure";
        if (measured !== (j.from === "jigger") || (measured && j.action !== "transfer") || (j.to === "jigger" && j.action !== "measure")) return;
        if (["garnish", "rim", "chill"].includes(j.action) && j.to !== "glass") return;
        if (j.action === "express" && j.to !== "glass" && j.to !== "mixing") return;
        const obj = j.ice ? labels.ice[j.ice] : j.garnish ? [j.garnish, ...(j.extraGarnish ?? [])].map((k) => labels.garnish[k]).join("、") : j.rim ? labels[j.rim] : "";
        const source = j.from ? labels.vessel[j.from] + " → " : "";
        const label = [labels.action[j.action], obj, source + labels.vessel[j.to]].filter(Boolean).join(" · ");
        addStep(steps, j.action, j.to, label, j.part, j.tool ? toolOf(j.tool).en : null, j.from ?? null);
        const step = steps.at(-1)!;
        if (j.part) {
            const i = [...unused].find((k) => match(step, parts[k]!));
            if (i === undefined) return;
            unused.delete(i);
            step.amount = amount(j.part.amount);
            step.description_zh = lineOf(step, j.part, stock);
        }
        if (j.action === "ice" && !j.part && j.ice) {
            step.ice_kind = j.ice;
            step.ice_ml = j.iceMl ?? iceAmount(j.ice);
        }
        if (j.seconds && fmt(j.seconds) >= 0.01) step.duration = fmt(j.seconds);
        if (measured) step.optional = steps.at(-2)!.optional;
    }
    if (unused.size || steps.at(-1)?.action === "measure") return;
    addStep(steps, "finish", "glass", "核对杯中原料与配方，展示成品。");
    return steps;
}

export function stepText(steps: Step[]) {
    return steps
        .slice(0, -1)
        .map((s, i) => i + 1 + ". " + s.description_zh)
        .join("\n");
}
