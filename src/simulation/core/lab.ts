import { glassFor, toolFor } from "./plan";
import { fromRecipe, sumMl, type Dose, type Formula, type Method } from "./recipe";
import type { Mix } from "../useWorkshop";
import type { ToolId } from "../rendering/types";

export function withWater(parts: Dose[], percent: number) {
    return (sumMl(parts) * percent) / 100;
}

export function toolsFor(method: Method | null): ToolId[] {
    switch (method?.zh?.model) {
        case "shake":
            return ["jigger", "boston", "hawthorne"];
        case "blend":
            return ["jigger", "blender"];
        case "stir":
            return ["jigger", "mixing", "spoon", "julep"];
        case "muddle":
            return ["jigger", "muddler"];
        case "layer":
            return ["jigger", "spoon"];
        default:
            return ["jigger"];
    }
}

export function mixOf(d: Formula): Mix {
    const parts = fromRecipe(d);
    const method = d.method ?? null;
    const primary = d.tools.map(toolFor).filter((m): m is ToolId => !!m);
    return {
        parts,
        method,
        steps: d.steps_stale ? undefined : d.steps,
        water: d.practice_water_ml ?? withWater(parts, method?.dilution_percentage ?? 0),
        glass: glassFor(d),
        instructions: d.instructions,
        garnish: d.garnish || "",
        name: d.name,
        tools: [...new Set([...primary, ...(d.utensils ?? []).map((m) => toolFor(m.name)).filter((m): m is ToolId => !!m)])],
    };
}
export function defaultMix(method: Method | null): Mix {
    return { parts: [], glass: "rocks", method, water: 0, instructions: "", garnish: "", name: "", tools: toolsFor(method) };
}
