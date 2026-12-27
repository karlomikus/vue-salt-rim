import gear from "@catalog/gear.json";
import { iceAmount, type Ice } from "../core/ice";
import type { GlassId, IceKind, VesselId } from "@/simulation/rendering/types";

// Pairs of height above the table and internal radius, in centimetres.
// Keep the wall and liquid on the very same silhouette. Only the inner cavity counts.
export type Profile = [number, number][];
export type Receptacle = GlassId | Exclude<VesselId, "glass">;

// Keep the two views consistent for the same displaced volume. Break up
// large amounts into at most 36 visible pieces per vessel.
export const maxPieces = 36;
// Crushed ice is dispensed by the scoop but drawn as individual chips.
const pieceVolume = (kind: IceKind) => (kind === "crushed" ? 2.18 : iceAmount(kind));
export function iceCount(kind: IceKind, ml: number) {
    return ml > 0 ? Math.min(maxPieces, Math.max(1, Math.round(ml / pieceVolume(kind)))) : 0;
}

// Radius of the sphere or scale of the chamfered 1.59 × 1.58 × 1.58 box.
export function iceRadius(kind: IceKind, ml = pieceVolume(kind)) {
    return Math.cbrt(ml / (kind === "sphere" ? (4 * Math.PI) / 3 : 4.02));
}

// Reserve whole pieces before grouping chips in a very full glass. Both
// renderers use the same budget and never round a small remainder to zero.
export function iceLayout(kind: IceKind, ml: number, mix?: Ice) {
    if (!mix) return [{ kind, ml, count: iceCount(kind, ml) }];
    const groups = (Object.keys(mix) as IceKind[]).map((kind) => ({ kind, ml: mix[kind]!, count: iceCount(kind, mix[kind]!) }));
    let available = maxPieces;
    groups.sort((a, b) => a.count - b.count);
    for (const [i, g] of groups.entries()) {
        g.count = Math.min(g.count, Math.floor(available / (groups.length - i)));
        available -= g.count;
    }
    return groups.sort((a, b) => pieceVolume(b.kind) - pieceVolume(a.kind));
}

export function frustum([a, r]: number[], [b, s]: number[]): number {
    return (Math.PI * (b - a) * (r * r + r * s + s * s)) / 3;
}

export function capacity(profile: Profile): number {
    return profile.slice(1).reduce((sum, point, i) => sum + frustum(profile[i]!, point), 0);
}

export function radiusAt(profile: Profile, y: number): number {
    if (y <= profile[0]![0]) return profile[0]![1];
    for (let i = 1; i < profile.length; i++) {
        const [top, outer] = profile[i]!;
        if (y > top) continue;
        const [bottom, inner] = profile[i - 1]!;
        return inner + ((outer - inner) * (y - bottom)) / (top - bottom);
    }
    return profile.at(-1)![1];
}

// The integral of the cross section of a tapered segment is a cubic in the radius.
// Solving it directly keeps shallow and conical glasses accurate at small doses.
export function level(profile: Profile, fraction: number): number {
    let remaining = capacity(profile) * Math.max(fraction, 0);
    for (let i = 1; i < profile.length; i++) {
        const start = profile[i - 1]!,
            end = profile[i]!;
        const ml = frustum(start, end);
        if (remaining < ml) {
            const [a, r] = start,
                [b, s] = end;
            const t = remaining / ml;
            const u = Math.abs(s - r) < 1e-6 ? t : (Math.cbrt(r ** 3 + t * (s ** 3 - r ** 3)) - r) / (s - r);
            return a + u * (b - a);
        }
        remaining -= ml;
    }
    return profile.at(-1)![0];
}

// The nominal sizes below are for the simulation only. Normalize the radial
// scale while preserving each distinct stem height, bowl contour and taper.
function bowl(ml: number, pairs: Profile): Profile {
    const factor = Math.sqrt(ml / capacity(pairs));
    return pairs.map(([y, r]) => [y, r * factor]);
}

export const profiles: Record<Receptacle, Profile> = {
    highball: [
        [1.2, 2.2],
        [1.34, 2.65],
        [1.7, 2.79],
        [13.85, 2.95],
        [14, 2.94],
    ],
    rocks: [
        [1.38, 2.7],
        [1.5, 3.04],
        [1.85, 3.14],
        [7.85, 3.38],
        [8.1, 3.36],
    ],
    "double-rocks": [
        [1.35, 2.8],
        [1.5, 3.58],
        [2, 3.72],
        [9.6, 3.93],
        [9.8, 3.91],
    ],
    collins: [
        [1.1, 2.06],
        [1.24, 2.48],
        [1.51, 2.63],
        [17.92, 2.73],
        [18.15, 2.71],
    ],
    shot: [
        [1.55, 1.18],
        [1.68, 1.43],
        [1.87, 1.53],
        [6.65, 2.15],
        [6.83, 2.13],
    ],
    martini: [
        [9.15, 0.32],
        [9.27, 0.61],
        [9.78, 1.07],
        [14.72, 5.23],
        [15.36, 5.86],
        [15.5, 5.9],
    ],
    cocktail: [
        [9.3, 0.4],
        [9.43, 0.76],
        [9.72, 1.05],
        [14.42, 4.81],
        [15.5, 5.17],
        [15.65, 5.19],
    ],
    coupe: [
        [10, 0.63],
        [10.1, 1.73],
        [10.52, 2.91],
        [11.12, 3.87],
        [11.98, 4.69],
        [12.9, 5.12],
        [13.62, 5.19],
        [14.1, 5.11],
        [14.34, 5.05],
    ],
    "nick-nora": [
        [9.4, 0.36],
        [9.52, 1.17],
        [10, 2.06],
        [10.9, 2.83],
        [12.5, 3.32],
        [13.75, 3.46],
        [15.04, 3.42],
        [15.9, 3.23],
    ],
    margarita: [
        [8.5, 0.59],
        [8.8, 1.59],
        [9.4, 2.32],
        [10.45, 2.66],
        [11.4, 2.8],
        [11.9, 3.37],
        [12.15, 4.3],
        [12.4, 5.3],
        [13, 5.96],
        [14, 6.26],
        [14.47, 6.3],
        [14.8, 6.25],
    ],
    flute: [
        [8.8, 0.4],
        [9.1, 0.93],
        [9.83, 1.55],
        [11.5, 2.04],
        [14.52, 2.32],
        [18.35, 2.33],
        [20.5, 2.19],
        [22.35, 1.99],
    ],
    wine: [
        [10.25, 0.7],
        [10.4, 1.9],
        [10.64, 2.59],
        [11, 3.16],
        [11.48, 3.66],
        [12.1, 4.04],
        [12.76, 4.28],
        [13.42, 4.41],
        [14.48, 4.49],
        [15.55, 4.44],
        [16.48, 4.29],
        [17.39, 4.04],
        [19.3, 3.55],
        [20.2, 3.32],
    ],
    hurricane: [
        [3.9, 0.8],
        [4.3, 1.89],
        [5.16, 2.93],
        [6.37, 3.65],
        [8.31, 3.96],
        [10.24, 3.75],
        [12.52, 3.1],
        [14.45, 2.54],
        [16.35, 2.34],
        [17.73, 2.46],
        [19.55, 3.12],
        [20.91, 3.69],
    ],
    fizzio: [
        [10.1, 1],
        [10.32, 3.3],
        [10.65, 4.28],
        [11.2, 5.33],
        [11.93, 5.76],
        [12.77, 5.88],
        [13, 5.82],
    ],
    absinthe: [
        [4.35, 0.81],
        [4.82, 1.77],
        [5.76, 2.07],
        [6.58, 1.91],
        [7.42, 1.36],
        [7.64, 1.44],
        [8.14, 2.18],
        [8.34, 2.49],
        [15.7, 3.65],
        [16.24, 3.82],
    ],
    "glass-mug": [
        [1.5, 2.9],
        [1.75, 3.26],
        [2.4, 3.45],
        [12.47, 3.57],
        [13.12, 3.54],
    ],
    "copper-mug": [
        [0.55, 3.35],
        [0.76, 3.82],
        [1.54, 4.08],
        [4.6, 4.51],
        [6.42, 4.42],
        [8.8, 4.02],
        [9.21, 4.13],
        [9.44, 4.22],
    ],
    "julep-cup": [
        [0.92, 2.85],
        [1.11, 3.1],
        [1.61, 3.15],
        [9.75, 3.88],
        [10.22, 3.99],
        [10.32, 4.07],
    ],
    tiki: [
        [1.3, 2.62],
        [1.79, 3.06],
        [6.6, 3.31],
        [8.51, 3.28],
        [13.1, 3.51],
        [15, 3.4],
        [15.47, 3.6],
    ],
    coconut: [
        [1.9, 1.31],
        [2.46, 2.98],
        [3.6, 4.21],
        [5.31, 5.11],
        [6.66, 5.41],
        [8.18, 5.32],
        [9.8, 4.75],
        [10.22, 4.52],
    ],
    "punch-bowl": bowl(4000, [
        [2.19, 4.2],
        [2.53, 6.9],
        [3.64, 8.77],
        [5.21, 10.19],
        [7.76, 11.61],
        [10.53, 12.02],
        [12.55, 11.79],
        [13.39, 11.87],
    ]),
    jigger: bowl(60, [
        [5.1, 0.7],
        [5.28, 0.97],
        [10.9, 2.47],
        [11.12, 2.49],
    ]),
    shaker: bowl(750, [
        [0.4, 2.95],
        [0.56, 3.16],
        [1.25, 3.22],
        [16.68, 4.36],
        [17.52, 4.43],
    ]),
    mixing: bowl(600, [
        [1.5, 3.12],
        [1.63, 3.51],
        [2.13, 3.78],
        [13.87, 4.06],
        [14.21, 4.18],
    ]),
    blender: bowl(1200, [
        [7.85, 2.89],
        [8.39, 3.59],
        [11.22, 4.14],
        [20.49, 5.43],
        [23.45, 5.74],
        [24.33, 5.97],
    ]),
};

for (const item of Object.values(gear.glasses)) {
    const id = item.model as GlassId;
    profiles[id] = bowl(item.capacity, profiles[id]);
}

export const stems = new Set<Receptacle>(["coupe", "cocktail", "martini", "nick-nora", "margarita", "flute", "wine", "hurricane", "fizzio", "absinthe"]);
