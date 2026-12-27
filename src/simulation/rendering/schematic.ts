import { profiles, stems, type Receptacle } from "@/simulation/rendering/profiles";
import type { ToolId, GlassId } from "@/simulation/rendering/types";

export function silhouette(id: Receptacle) {
    const p = profiles[id];
    const left = p.map(([y, r]) => [-r, -y]).reverse();
    const right = p.map(([y, r]) => [r, -y]);
    return "M" + [...left, ...right].map(([x, y]) => x + "," + y).join("L") + "Z";
}

export function cutaway(id: GlassId | ToolId | "shaker") {
    if (id in profiles) {
        const kind = id as Receptacle,
            p = profiles[kind],
            h = p.at(-1)![0];
        const base = -p[0]![0];
        const [heel, foot] = p[1]!;
        let detail = stems.has(kind)
            ? " M0," + base + "V0M-3.5,0H3.5"
            : ` M${-foot},${-heel}V-.27Q${-foot},0 ${0.25 - foot},0H${foot - 0.25}Q${foot},0 ${foot},-.27V${-heel}`;
        if (kind === "jigger") detail = " M-1,-5L-2,0H2L1,-5Z";
        if (kind === "glass-mug" || kind === "copper-mug") detail += " M4,-8Q9,-9 7,-5Q6,-2 4,-2";
        if (kind === "blender") detail = " M-4,-7H4L5,0H-5Z M-6,-24H6";
        const width = kind === "punch-bowl" ? 30 : 20;
        return { d: silhouette(kind) + detail, box: -width / 2 + " " + (-h - 2) + " " + width + " " + (h + 4) };
    }
    const drawings: Record<Exclude<ToolId, "jigger" | "mixing" | "blender">, string> = {
        boston: "M-5,0H5L7,13L4,27H-3L-7,13Z M-7,13H7",
        french: "M-5,1H5L7,17C7,30 -7,30 -7,17Z M-7,17H7",
        cobbler: "M-5,1H5L7,17L4,23V27H-4V23L-7,17Z M-7,17H7 M-4,23H4",
        spoon: "M0,8V24C-3,29 3,29 0,24 M0,8C-6,8 -3,-2 0,0 C3,-2 6,8 0,8 M-1,12L1,14M-1,15L1,17M-1,18L1,20",
        julep: "M0,14V27 M0,14 A5,7 0 1,0 -.1,14 M-3,4L3,4 M-3,7L3,7 M-3,10L3,10",
        hawthorne: "M0,14V27 M0,14 A7,7 0 1,0 -.1,14 M0,12A5,5 0 1,0 -.1,12 M-9,10H-6 M6,10H9",
        fine: "M0,14V27 M0,14A7,7 0 1,0 -.1,14 M-6,4H6 M-6,7H6 M-6,10H6 M-3,1V13M0,1V13M3,1V13",
        muddler: "M-3,0C-4,8 0,10 -2,24Q0,28 2,24C0,10 4,8 3,0Z M-3,4H3",
        tongs: "M-4,0L-2,24Q0,29 2,24L4,0 M-4,0L-3,2 M4,0L3,2",
        tweezers: "M-1,0L-1.3,15L-.4,22V27H.4V22L1.3,15L1,0M-.7,20H.7",
        scoop: "M0,15V27 M0,15A5,7 0 1,0 -.1,15 M-3,2H3",
        press: "M-6,11Q0,-5 6,11Z M-6,11L-2,27 M-6,11L5,25",
        peeler: "M-2,0L-1,16L-6,24V27H6V24L1,16L2,0Z M-6,24H6",
        pick: "M0,0V24M0,24A1.5,1.5 0 1,0 -.1,24",
        atomizer: "M-4,0H4V17L2,20V26H-2V20L-4,17Z M2,24H5",
        zester: "M0,0V12M-3,12H3V27H-3Z M-2,15H2 M-2,18H2 M-2,21H2 M-2,24H2",
        "channel-knife": "M-2,1H2V18L4,21V24H-4V21L-2,18ZM-2,24Q0,30 2,24",
        "bar-knife": "M-1,0H1V12H3L2,27Q-2,23 -2,12H-1Z",
        "ice-knife": "M-1,0H1V12H4V26H-4V12H-1Z",
        chipper: "M0,0V12 M-4,26V12H4V26M0,12V26",
        "ice-pick": "M-2,0H2V13H-2Z M0,13V27",
        smoker: "M-8,9H8V13H4V18H-4V13H-8Z M-3,13H3",
    };
    return { d: drawings[id as keyof typeof drawings], box: "-12 -31 24 34", transform: "scale(1,-1)" };
}
