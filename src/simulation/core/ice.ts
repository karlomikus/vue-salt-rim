import type { IceKind } from "../rendering/types";

// Estimated displacement of one piece, or of one scoop of crushed ice.
// An explicitly measured ingredient has its own amount on the recipe.
const volume = { cube: 27, block: 65, crushed: 45, sphere: 78 };
export const iceTypes = Object.keys(volume) as IceKind[];
export const iceAmount = (kind: IceKind) => volume[kind];

export type Ice = Partial<Record<IceKind, number>>;

export const iceVolume = (ice: Ice) => Object.values(ice).reduce((sum, ml) => sum + ml, 0);

export function addIce(ice: Ice, kind: IceKind, ml: number) {
    ice[kind] = (ice[kind] ?? 0) + ml;
}

// The heat balance determines total melt. Distribute it by remaining volume,
// without introducing an unsupported melt coefficient for each kind of ice.
export function meltIce(ice: Ice, requested: number) {
    const total = iceVolume(ice);
    const melted = Math.min(total, requested);
    if (melted > 0) {
        for (const kind of Object.keys(ice) as IceKind[]) {
            if (melted === total) delete ice[kind];
            else ice[kind]! *= 1 - melted / total;
        }
    }
    return melted;
}

// A straight pour can carry crushed ice and whole pieces, but must not split
// a large block or an ice sphere to make it fit the receiving vessel.
export function transferIce(from: Ice, to: Ice, space: number) {
    for (const kind of Object.keys(from) as IceKind[]) {
        const available = from[kind]!;
        const count = Math.max(1, Math.round(available / iceAmount(kind)));
        const piece = available / count;
        const moved = space >= available ? available : kind === "crushed" ? space : Math.floor(space / piece) * piece;
        if (!moved) continue;
        addIce(to, kind, moved);
        if (moved === available) delete from[kind];
        else from[kind] = available - moved;
        space -= moved;
    }
}

export function iceView(ice: Ice) {
    const kinds = (Object.keys(ice) as IceKind[]).sort((a, b) => ice[b]! - ice[a]!);
    return { ice: kinds[0], iceMl: iceVolume(ice), iceMix: kinds.length > 1 ? { ...ice } : undefined };
}
