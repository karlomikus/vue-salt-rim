// Run knowledge/check.mjs in the data repository for starter translations.
import { readFileSync } from "node:fs";
const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const bundle = (group, code) => read("src/locales/" + group + "/" + code + ".json");
const locales = Object.keys(bundle("messages", "en-US").locales).filter((code) => code !== "help" && code !== "zh-CN");
const failures = [];
const academy = bundle("academy", "en-US");
const digits = (s) => (s.replace(/&(?:amp;)*#\d+;/g, " ").match(/\d+|[¼½¾⅓⅔⅛⅜⅝⅞]/gu) || []).join(",");
// A translated quantity can keep the same digits but acquire a different unit.
// Match explicit measures and their common inflections, not bare words like "cup".
const measures = [
    ["oz", /[\d¼½¾⅓⅔⅛⅜⅝⅞][\s-]*(?:fluid )?(?:oz|ounces?)\b/gi, /(?:\b|\d)(?:oz\b|ounce|onz|onc|(?:flüssigkeits?)?unz|(?:neste)?unss|uns\b|unc|unč)/giu],
    ["ml", /\d\s*(?:ml\b|millilit)/gi, /(?:\b|\d)(?:ml\b|mil{1,2}ilit)/gi],
    ["proof", /\d+[\s-]*proof\b/gi, /\d+[\s-]*proof/gi],
    ["lb", /\d\s*(?:lb|pound)s?\b/gi, /\b(?:lbs?\b|pounds?\b|libb?r|fun[ta]|pund|pond\b|pfund|pauna|livre)/giu],
    ["quart", /\d\s*quarts?\b/gi, /\b(?:quart|kvart|kwart)/gi],
    ["cup", /\d\s*cups?\b/gi, /(?<!\p{L})(?:cups?|tass|tazz|kop|szklan|kup[pi]|šalic|šál|hrn)/giu],
];
function checkUnits(source, text, path) {
    for (const [unit, pattern, translated] of measures) {
        const count = source.match(pattern)?.length ?? 0;
        if (count && (text.match(translated)?.length ?? 0) < count) failures.push(path + " check " + unit);
    }
}
function inspect(template, actual, path, checkNumbers = true) {
    if (typeof template === "string") {
        if (typeof actual !== "string" || !actual.trim()) failures.push(path + " missing text");
        else if (/\p{Script=Han}|\uFFFD/u.test(actual)) failures.push(path + " unexpected characters");
        else if (checkNumbers && digits(template) !== digits(actual)) failures.push(path + " numbers " + digits(template) + " → " + digits(actual));
        else if (checkNumbers) checkUnits(template, actual, path);
        return 1;
    }
    if (!actual || typeof actual !== "object" || Array.isArray(actual) !== Array.isArray(template)) {
        failures.push(path + " wrong shape");
        return 0;
    }
    for (const key of Object.keys(actual)) if (!Object.hasOwn(template, key)) failures.push(path + "/" + key + " obsolete entry");
    let count = 0;
    for (const [key, value] of Object.entries(template)) count += inspect(value, actual[key], path + "/" + key, checkNumbers);
    return count;
}
for (const code of locales) {
    const count = inspect(academy, bundle("academy", code), code + "/academy");
    console.log(code, count, "lesson strings");
}
for (const problem of failures) console.error(problem);
if (failures.length) process.exitCode = 1;
