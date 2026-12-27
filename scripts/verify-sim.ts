/** Read-only QA on a local bar populated with the default catalog. Reports never include user data. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { analyze, companion, fmt, fromRecipe, sumMl, type Dose, type Formula, type Material } from "../src/simulation/core/recipe";
import { iceVolume } from "../src/simulation/core/ice";
import { contents, aggregate, dilution, vessels, viewOf, volume } from "../src/simulation/core/engine";
import { replay, glassFor, fittedGlass } from "../src/simulation/core/plan";

import { demonstrationRange } from "../src/academy/demonstration";
import type { Technique } from "../src/composables/useBarLanguage";
import techniques from "../resources/data/knowledge/techniques.json";
import chapters from "../src/academy/chapters.json";
import classics from "../src/academy/classics.json";

const origin = new URL(process.env.BAR_TEST_URL ?? "http://localhost:18083");
if (!["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname) || !["http:", "https:"].includes(origin.protocol)) throw new Error("仅支持本机测试服务");
const { BAR_TOKEN, BAR_ID } = process.env;
if (!BAR_TOKEN || !BAR_ID) throw new Error("请临时设置 BAR_TOKEN 和测试酒吧编号 BAR_ID");
const headers = { Authorization: "Bearer " + BAR_TOKEN, "Bar-Assistant-Bar-Id": BAR_ID, Accept: "application/json" };
async function list<T>(resource: string, include: string) {
    const rows: T[] = [];
    for (let page = 1; ; page++) {
        const url = new URL("/bar/api/" + resource, origin.origin);
        url.search = new URLSearchParams({ per_page: "500", page: String(page), include }).toString();
        const response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(30000) });
        if (!response.ok) throw new Error(resource + " " + response.status);
        const body = (await response.json()) as { data: T[]; meta: { last_page: number } };
        rows.push(...body.data);
        if (body.meta.last_page === page) return rows;
    }
}
const all = await list<Formula>("cocktails", "ingredients.ingredient,glass,method,utensils");
const drinks = all.filter((d) => d.catalog_id);
const ingredients = await list<Material>("ingredients", "prices,tasteDescriptors,substitutes");
const stock = new Map(ingredients.map((x) => [x.id, x]));
const official = (name: string) => Object.keys(JSON.parse(readFileSync(new URL("../resources/data/knowledge/" + name + ".json", import.meta.url), "utf-8")));
const resized: string[] = [];
const abvCheck = { comparable: 0, unknown: 0, conflicts: [] as string[] };
const failures: Record<string, string[]> = {};
const outcomes: Record<string, { steps: number; support: string; ml: number; iceMl: number; meltMl: number; glass: string }> = {};

// A recipe can contain several rows of the same material. A transfer may also
// split a single dose. Check each original unit independently across vessels.
function sameQuantities(input: Dose[], current: Dose[], field: "amount" | "ml") {
    const totals = (doses: Dose[]) => {
        const result = new Map<string, number>();
        for (const p of doses) {
            const key = p.id + "-" + p.units;
            result.set(key, (result.get(key) ?? 0) + p[field]);
        }
        return result;
    };
    const a = totals(input);
    const b = totals(current);
    return a.size === b.size && [...a].every(([key, n]) => b.has(key) && Math.abs(b.get(key)! - n) <= 1e-6);
}

let checkedStates = 0;
const totals: Record<string, number> = {};
const catalog = new Set<string>();
let passed = 0,
    stepCount = 0;
for (const d of drinks) {
    const id = d.catalog_id!;
    if (catalog.has(id)) throw new Error(id + " appears twice");
    catalog.add(id);
    totals[d.simulation] = (totals[d.simulation] || 0) + 1;
    stepCount += d.steps.length;
    const chosen = fittedGlass(d, stock);
    if (chosen.model !== glassFor(d)) resized.push(id);
    const { bench, history, issues } = replay(d, stock, chosen.capacity);
    // Check each transition, including partially filled work vessels and the
    // spent ice discarded before a reverse dry shake.
    let inputMl = 0,
        discardedMl = 0;
    const added: Dose[] = [];
    for (const [index, { job, state }] of history.entries()) {
        if (job.part) added.push(job.part);
        const current = vessels.flatMap((key) => contents(state.cups[key]));
        if (!sameQuantities(added, current, "amount") || !sameQuantities(added, current, "ml")) (failures.component ??= []).push(id + "@" + (index + 1));
        inputMl += job.action === "ice" ? job.iceMl! : (job.part?.ml ?? 0);
        if (job.drainIce) discardedMl += iceVolume(history[index - 1]!.state.cups[job.to].ice);
        let accounted = 0;
        for (const key of vessels) {
            const v = state.cups[key];
            const occupied = volume(v) + iceVolume(v.ice);
            if (volume(v)) {
                const view = viewOf(v, stock);
                const layers = view.layers!;
                const colors = [view.color, ...layers.map((part) => part.color)];
                if (view.gradient) colors.push(view.gradient.top, view.gradient.bottom);
                if (colors.some((color) => !/^#[0-9a-f]{6}$/i.test(color)) || layers.some((part) => !(part.opacity! >= 0 && part.opacity! <= 1))) {
                    (failures.appearance ??= []).push(id + "@" + (index + 1) + " " + key);
                }
                if (Math.abs(layers.reduce((sum, part) => sum + part.ml, 0) - view.ml) > 1e-6 || (view.gradient && layers.length !== 1)) {
                    (failures.layers ??= []).push(id + "@" + (index + 1) + " " + key);
                }
            }
            if (!Number.isFinite(v.slushMl) || v.slushMl < 0 || v.slushMl > (v.ice.crushed ?? 0) + 1e-6) {
                (failures.slush ??= []).push(id + "@" + (index + 1) + " " + key);
            }
            if (!Number.isFinite(occupied + v.temperature) || occupied < 0 || occupied > v.capacity + 1e-6 || Object.values(v.ice).some((ml) => ml < 0) || dilution(v) < 0) {
                (failures.capacity ??= []).push(id + "@" + (index + 1) + " " + key);
            }
            accounted += occupied;
        }
        if (Math.abs(inputMl - discardedMl - accounted) > 1e-6) (failures.balance ??= []).push(id + "@" + (index + 1));
        checkedStates++;
    }
    const glass = bench.cups.glass;
    outcomes[id] = {
        steps: d.steps.length,
        support: d.simulation,
        ml: fmt(volume(glass)),
        iceMl: fmt(iceVolume(glass.ice)),
        meltMl: fmt(dilution(glass)),
        glass: chosen.model,
    };
    const aside = companion(d);
    const side = contents(bench.cups.mixing);
    if (side.some((p) => !aside.includes(p.id)) || aside.some((id) => !side.some((p) => p.id === id))) (failures.side ??= []).push(id);
    const rows = aggregate([...contents(glass), ...side]);
    const expected = aggregate(fromRecipe(d));
    for (const { index, issue } of issues) (failures[issue] ??= []).push(id + "@" + (index + 1));
    const analysis = analyze(expected, (sumMl(expected) * (d.method?.dilution_percentage ?? 0)) / 100, stock);
    if (!d.method || d.abv === null || analysis.abv === null) abvCheck.unknown++;
    else {
        abvCheck.comparable++;
        if (Math.abs(analysis.abv - d.abv) > 0.01001) abvCheck.conflicts.push(id + " " + analysis.abv + "/" + d.abv);
    }
    const changed = !sameQuantities(expected, rows, "amount");
    if (changed) (failures.amount ??= []).push(id);
    if (!bench.finished || !Number.isFinite(volume(glass)) || (sumMl(expected) > 0 && !volume(glass))) (failures.unfinished ??= []).push(id);
    else if (!issues.length && !changed) passed++;
}
const missing = (key: string, ids: string[], set: Set<string>) => {
    const gap = ids.filter((id) => !set.has(id));
    if (gap.length) failures[key] = gap;
};
const source = official("cocktails");
missing("missingCocktail", source, catalog);
missing("missingMaterial", official("ingredients"), new Set(ingredients.map((x) => x.catalog_id!)));
const classicIds = Object.keys(classics);
const lessons = chapters.flatMap((c) => c.lessons);
const references = [...chapters, ...lessons].flatMap((item) => item.examples);
missing("course", [...new Set([...references, ...classicIds])], catalog);
const demonstrations: Record<string, string[]> = {};
const linked = { actions: 0, reference: [] as string[] };
for (const recipe of drinks) {
    for (const skill of recipe.techniques as Technique[]) {
        const [from, to] = demonstrationRange(recipe, skill);
        const key = recipe.catalog_id + "/" + skill;
        if (from === -1 && (skill === "prep" || skill === "foam") && recipe.zh?.instructions) linked.reference.push(key);
        else if (from < 0 || to < from || to >= recipe.steps.length) (failures.lessonLink ??= []).push(key);
        else linked.actions++;
    }
}
linked.reference.sort();
for (const skill of Object.keys(techniques) as Technique[]) {
    demonstrations[skill] = [];
    for (const id of techniques[skill].examples) {
        const recipe = drinks.find((d) => d.catalog_id === id);
        if (!recipe) {
            (failures.demonstration ??= []).push(skill + "/" + id);
            continue;
        }
        const [from, to] = demonstrationRange(recipe, skill);
        if (from < 0 || to < from || to >= recipe.steps.length || !recipe.techniques.includes(skill)) {
            (failures.demonstration ??= []).push(skill + "/" + id);
        } else demonstrations[skill].push(id + " · " + (from + 1) + "–" + (to + 1));
    }
}
const academy = {
    chapters: chapters.length,
    lessons: lessons.length,
    references: references.length,
    classics: classicIds.length,
    techniques: Object.keys(techniques).length,
    examples: Object.values(demonstrations).flat().length,
    linked,
};
const result = { total: drinks.length, stepCount, checkedStates, passed, totals, academy, abvCheck, resized, failures };
console.log({ ...result, failures: Object.fromEntries(Object.entries(failures).map(([k, v]) => [k, [v.length, ...v.slice(0, 8)]])) });
if (process.argv.includes("--report")) {
    mkdirSync(new URL("../test-results/", import.meta.url), { recursive: true });
    writeFileSync(new URL("../test-results/simulation-coverage.json", import.meta.url), JSON.stringify({ ...result, demonstrations, outcomes }, null, 2) + "\n");
}
if (!drinks.length || passed !== drinks.length || Object.keys(failures).length > 0 || abvCheck.conflicts.length) process.exitCode = 1;
