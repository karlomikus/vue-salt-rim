/**
 * Run from the repository root. Uses the same Vue compiler and message parser as the UI.
 * Does not write into locale files. --report updates the release coverage table.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { parse } from "vue/compiler-sfc";
import { createParser } from "@intlify/message-compiler";
import { parseVueFiles } from "vue-i18n-extract";

const errors = [];
const parser = createParser({ location: false, onError: (error) => errors.push(error.message) });
function slots(message) {
    const args = new Set();
    const body = parser.parse(message).body;
    for (const segment of body.cases ?? [body]) {
        for (const item of segment.items) {
            if (item.key !== undefined) args.add(item.key);
            if (item.index !== undefined) args.add(item.index);
        }
    }
    return [...args].sort().join(",");
}
function flatten(object, prefix = "") {
    const all = {};
    for (const [key, value] of Object.entries(object)) {
        const path = prefix + key;
        if (typeof value === "string") all[path] = value;
        else Object.assign(all, flatten(value, path + "."));
    }
    return all;
}
const [en, zh] = ["en-US", "zh-CN"].map((l) => flatten(JSON.parse(readFileSync("src/locales/messages/" + l + ".json", "utf8"))));
const keys = Object.keys(en);
let localized = 0,
    withSlots = 0;
for (const k of new Set([...keys, ...Object.keys(zh)])) {
    if (!zh[k]?.trim() || !en[k]?.trim()) {
        errors.push("Missing or empty message " + k);
        continue;
    }
    const a = slots(en[k]),
        b = slots(zh[k]);
    if (a) withSlots++;
    if (a !== b) errors.push(k + " parameter mismatch " + a + " / " + b);
    if (/[\u3400-\u9fff]/.test(zh[k])) localized++;
    else if (k !== "ui.currencyExamples" && /[A-Za-z]{2}/.test(zh[k])) errors.push(k + " untranslated " + zh[k]);
}

const locales = Object.keys(JSON.parse(readFileSync("src/locales/messages/en-US.json", "utf8")).locales).filter((code) => code !== "help");
const coverage = [];
for (const locale of locales) {
    const pack = flatten(JSON.parse(readFileSync("src/locales/messages/" + locale + ".json", "utf8")));
    for (const key of new Set([...keys, ...Object.keys(pack)])) {
        if (!en[key]?.trim() || !pack[key]?.trim()) {
            errors.push(locale + ": missing or extra key " + key);
            continue;
        }
        if (slots(en[key]) !== slots(pack[key])) errors.push(locale + ": parameter mismatch " + key);
        if (locale !== "zh-CN" && /\p{Script=Han}/u.test(pack[key])) errors.push(locale + ": Chinese text in " + key);
    }
    coverage.push("| " + locale + " | " + Object.keys(pack).length + " / " + keys.length + " |");
}
const refs = parseVueFiles("./src/**/*.{vue,ts}").filter((item) => !item.file.includes("__tests__"));
const found = new Set();
for (const item of refs) {
    const k = item.path;
    if (k in en) found.add(k);
    else if (!keys.some((key) => key.startsWith(k.split("$")[0]))) errors.push(item.file + ":" + item.line + " missing reference " + k);
}
// The extractor also returns prefixes of computed keys. Check complete literals
// separately, including both branches of conditional labels in Vue templates.
const sourceFiles = readdirSync("src", { recursive: true }).filter((x) => /\.(vue|ts)$/.test(x) && !x.includes("__tests__") && !x.endsWith(".d.ts"));
const direct = /(?:^|[^\w$])\$?t\(\s*["']([\w.-]+)["']\s*[,)]/g;
const branch = /(?:^|[^\w$])\$?t\([^?\n]*\?\s*["']([\w.-]+)["']\s*:\s*["']([\w.-]+)["']\s*[,)]/g;
for (const file of sourceFiles) {
    const source = readFileSync("src/" + file, "utf8");
    for (const pattern of [direct, branch])
        for (const match of source.matchAll(pattern)) {
            for (const k of match.slice(1)) {
                if (k in en) found.add(k);
                else errors.push(file + ":" + source.slice(0, match.index).split("\n").length + " missing complete key " + k);
            }
        }
}
const inert =
    /^(?:Bar Assistant(?: v[\w.]+ ↗)?|Salt Rim (?:v[\w.]+ ↗|· MIT)|The Batch Cocktail Calculator|GitHub|barassistant\.app|JavaScript ·|PHP ·|ml(?:\/s| ·)?|oz|cl|kcal|ABV|Ctrl\+K|Esc|https:\/\/)$/;
let staticText = 0;
const templates = sourceFiles.filter((x) => x.endsWith(".vue"));
for (const file of templates) {
    const { descriptor } = parse(readFileSync("src/" + file, "utf8"));
    if (!descriptor.template) continue;
    const inspect = (raw, line) => {
        const text = raw.trim().replace(/\s+/g, " ");
        if (!/[A-Za-z]{2}/.test(text)) return;
        // The CSV field names are the actual import protocol.
        if (inert.test(text) || (file.endsWith("IngredientImport.vue") && /^(?:(?:name|strength|description|origin|color|sugar_g_per_ml|acidity|distillery),?)+$/.test(text)))
            staticText++;
        else errors.push(file + ":" + line + " check literal " + text);
    };
    function walk(node) {
        if (node.type === 2) inspect(node.content, node.loc.start.line);
        if (node.type === 1)
            for (const prop of node.props) {
                if (prop.type === 6 && ["title", "alt", "aria-label", "placeholder"].includes(prop.name) && prop.value) inspect(prop.value.content, prop.loc.start.line);
            }
        for (const child of node.children ?? []) walk(child);
    }
    walk(descriptor.template.ast);
}
const counts = {
    locales: locales.length,
    english: keys.length,
    chinese: Object.keys(zh).length,
    withHan: localized,
    withSlots,
    literalKeys: found.size,
    templates: templates.length,
    staticText,
    errors: errors.length,
};
console.log(counts);
if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
} else if (process.argv.includes("--report")) {
    mkdirSync("test-results", { recursive: true });
    writeFileSync(
        "test-results/locale-coverage.md",
        [
            "# Interface language coverage",
            "",
            "Run `node scripts/audit-ui.mjs --report` from the repository root.",
            "",
            "| Locale | Keys |",
            "| --- | ---: |",
            ...coverage,
            "",
            "| Check | Count |",
            "| --- | ---: |",
            "| Simplified Chinese keys / English keys | " + counts.chinese + " / " + counts.english + " |",
            "| Simplified Chinese messages containing Han characters | " + localized + " |",
            "| Messages with matching placeholders | " + withSlots + " |",
            "| Distinct statically identified keys | " + found.size + " |",
            "| Vue components scanned | " + templates.length + " |",
            "| Allowed identifiers and units | " + staticText + " |",
            "| Problems | 0 |",
            "",
            "Check dynamic keys in the browser. Key coverage alone cannot establish the quality of a translation.",
            "",
        ].join("\n"),
    );
}
