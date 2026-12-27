export type VesselId = "glass" | "jigger" | "shaker" | "mixing" | "blender";
export type SceneItem = VesselId | "bottle" | "ice" | "tool" | "garnish";
export type IceKind = "cube" | "block" | "crushed" | "sphere";
export type Action =
    | "measure"
    | "pour"
    | "transfer"
    | "ice"
    | "shake"
    | "dryShake"
    | "stir"
    | "muddle"
    | "blend"
    | "layer"
    | "strain"
    | "doubleStrain"
    | "chill"
    | "rim"
    | "top"
    | "express"
    | "garnish"
    | "finish";

export type GlassId =
    | "highball"
    | "rocks"
    | "double-rocks"
    | "martini"
    | "coupe"
    | "nick-nora"
    | "collins"
    | "cocktail"
    | "fizzio"
    | "julep-cup"
    | "absinthe"
    | "glass-mug"
    | "tiki"
    | "coconut"
    | "margarita"
    | "flute"
    | "hurricane"
    | "wine"
    | "copper-mug"
    | "shot"
    | "punch-bowl";
export type ToolId =
    | "boston"
    | "cobbler"
    | "french"
    | "jigger"
    | "mixing"
    | "spoon"
    | "hawthorne"
    | "julep"
    | "fine"
    | "muddler"
    | "tongs"
    | "scoop"
    | "blender"
    | "press"
    | "peeler"
    | "pick"
    | "atomizer"
    | "zester"
    | "channel-knife"
    | "bar-knife"
    | "ice-knife"
    | "chipper"
    | "ice-pick"
    | "smoker"
    | "tweezers";
export type GarnishId =
    | "lemon"
    | "lime"
    | "orange"
    | "mint"
    | "cherry"
    | "twist"
    | "olive"
    | "pineapple"
    | "powder"
    | "grapefruit"
    | "cucumber"
    | "basil"
    | "rosemary"
    | "apple"
    | "cinnamon"
    | "bitters";

export interface Bottle {
    name: string;
    color: string; // CSS hex
    opacity?: number; // 0..1
    kind?: "spirit" | "liqueur" | "bitters" | "juice" | "syrup" | "soda" | "tonic" | "wine" | "solid" | "other";
    abv?: number | null; // 0..100
    usedMl?: number; // selected liquid in all simulated vessels, excluding melt
}

export interface VesselView {
    ml: number; // liquid + dilution, excludes solid ice
    capacity: number; // ml
    color: string; // hex
    opacity?: number; // 0..1
    layers?: { ml: number; color: string; opacity?: number }[]; // bottom to top
    gradient?: { top: string; bottom: string; fraction: number }; // diffusing syrup, no extra volume
    ice?: IceKind;
    iceMl?: number; // displaced solid volume in ml, zero is empty
    slushMl?: number; // portion suspended in the drink after blending
    iceMix?: Partial<Record<IceKind, number>>; // per-kind remainder when two or more ice forms coexist
    foam?: number; // 0..1
    bubbles?: number; // 0..1
    chilled?: boolean;
    rim?: "salt" | "sugar";
    rimFraction?: number; // arc of the rim to coat, e.g. 0.5 for half
    garnish?: GarnishId[];
    solids?: { name: string; color: string }[];
    crushed?: boolean;
}

// For a discrete change, send updated vessels and a fresh cue in one tick.
// For a continuous pour, keep cue.live true until stopped and update the vessels.
// A demonstration carries the engine's projected state. The live vessels stay unchanged.
export interface Cue {
    id: number; // monotonically increasing
    action: Action;
    to: VesselId;
    from?: VesselId | "bottle";
    live?: boolean;
    demo?: Record<VesselId, VesselView>;
    overflow?: number; // ml
}

export interface SceneProps {
    vessels: Record<VesselId, VesselView>;
    target: VesselId;
    glass: GlassId;
    tool?: ToolId;
    bottle?: Bottle;
    ice?: IceKind;
    garnish?: GarnishId;
    cue?: Cue;
    mode?: "auto" | "simple" | "3d";
    view?: "front" | "top" | "close";
    volume?: number; // 0..1, zero disables synthesized effects
    finished?: boolean; // keep the serving glass in the foreground after the cue
    readonly?: boolean; // academy playback, orbit without changing ingredients
}

export interface SceneEvents {
    pick: [item: SceneItem]; // single click
    drop: [from: SceneItem, to: VesselId]; // drag a vessel / ice / garnish / utensil, not bottle
    pour: [to: VesselId | null]; // bottle held over vessel; null when leaving, releasing or cancelling
    done: [id: number]; // last discrete cue finished
    mode: [value: "simple" | "3d"]; // effective mode
}

// BarScene.vue uses SceneProps / SceneEvents. ModelViewer.vue uses ViewerProps.
export interface ViewerProps {
    model: GlassId | ToolId;
    mode?: "auto" | "simple" | "3d";
}
