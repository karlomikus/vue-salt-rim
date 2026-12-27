import type { GarnishId } from "../rendering/types";

// The first model is the one picked up on screen. Keep the others on the
// finished drink. An alternative in the same clause is not a second garnish.
const motifs: [GarnishId, RegExp][] = [
    ["pineapple", /pineapple|凤梨|菠萝/i],
    ["grapefruit", /grapefruit|葡萄柚|西柚/i],
    ["lime", /\blimes?\b|青柠|莱姆/i],
    ["lemon", /\blemons?\b|(?<!青)柠檬/i],
    ["orange", /orange|橙/i],
    ["mint", /mint|薄荷/i],
    ["cherry", /cherr(?:y|ies)|樱桃/i],
    ["olive", /olives?|橄榄/i],
    ["cucumber", /cucumber|黄瓜|青瓜/i],
    ["basil", /basil|罗勒|九层塔/i],
    ["rosemary", /rosemary|迷迭香/i],
    ["apple", /\bapples?\b|苹果/i],
    ["bitters", /bitters|苦精|阿马戈|Amargo|安格斯图拉|Angostura/i],
];
export const citrus: GarnishId[] = ["orange", "grapefruit", "lemon", "lime", "twist"];
export function garnishModels(text: string, express = false): GarnishId[] {
    const selection = new Set<GarnishId>();
    for (let clause of text.split(/[,;，。；、]|\band then\b/iu)) {
        if (!express && /discard|弃去|丢弃|丢掉|扔掉|不留|取出|弃掉|不放入/i.test(clause)) continue;
        clause = clause.split(/或|\bor\b/i)[0]!;
        if (!express && /grated|powder|nutmeg|粉|肉豆蔻|刨碎/i.test(clause)) selection.add("powder");
        else if (!express && /cinnamon|肉桂/i.test(clause)) selection.add("cinnamon");
        const matches = motifs.filter(([id, pattern]) => pattern.test(clause) && (!express || citrus.includes(id)));
        matches.sort((a, b) => clause.search(a[1]) - clause.search(b[1]));
        for (const [id] of matches) {
            if (!express && citrus.includes(id) && /express|挤出|挤压|释放|喷油/i.test(clause) && !/留在|放入|drop|place|not expressed|未.*挤压/i.test(clause)) continue;
            selection.add(!express && citrus.includes(id) && /peel|twist|zest|果皮|柠檬皮|橙皮|柚皮|青柠皮/i.test(clause) ? "twist" : id);
        }
        if (!matches.length && /peel|twist|zest|卷皮|果皮卷/i.test(clause)) selection.add("twist");
    }
    if (/任选|任取一种|choose (?:one|a)|your choice/i.test(text)) return [...selection].slice(0, 1);
    return [...selection];
}
