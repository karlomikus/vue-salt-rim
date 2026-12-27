import * as T from "three";
import { vessel } from "@/simulation/rendering/glassware";
import { tau } from "@/simulation/rendering/geometry";
import { garnish, solids } from "@/simulation/rendering/ingredients";
import { Liquid } from "@/simulation/rendering/liquid";
import { Ice } from "@/simulation/rendering/ice";
import { profiles, radiusAt, type Receptacle } from "@/simulation/rendering/profiles";
import type { Studio } from "@/simulation/rendering/studio";
import { looseIce, ramp, type Frame } from "@/simulation/rendering/motion";
import type { GarnishId, VesselId, VesselView } from "@/simulation/rendering/types";

function coating(mat: T.Material, radius: number, y: number, fraction: number) {
    const geo = new T.DodecahedronGeometry(1);
    const amount = Math.ceil(radius * 153 * fraction);
    const beads = new T.InstancedMesh(geo, mat, amount);
    const point = new T.Object3D();
    for (let i = 0; i < amount; i++) {
        const phi = 0.72 + tau * fraction * ((i + 0.31 * Math.sin(i * 91)) / amount - 0.5);
        const r = radius + Math.cos(i * 183) * 0.082;
        const edge = Math.min(i, amount - i) / amount;
        const taper = fraction === 1 ? 1 : Math.min(0.96, 0.37 + edge * 11);
        point.position.set(Math.sin(phi) * r, y + 0.114 * Math.sin(i * 123), Math.cos(phi) * r);
        point.rotation.set(i * 0.71, i * 0.54, i * 0.63);
        point.scale.setScalar(taper * (0.043 + Math.abs(Math.sin(i * 147)) ** 2 * 0.084));
        point.updateMatrix();
        beads.setMatrixAt(i, point.matrix);
    }
    return beads;
}

function condensation(kind: Receptacle) {
    const geo = new T.SphereGeometry(1, 7, 5);
    const material = new T.MeshStandardMaterial({ color: "#d5f2ff", roughness: 0.13, metalness: 0.12, transparent: true, opacity: 0.21, depthWrite: false });
    const beads = new T.InstancedMesh(geo, material, 417);
    const p = profiles[kind],
        [bottom] = p[0]!,
        [top] = p.at(-1)!;
    const point = new T.Object3D();
    for (let i = 0; i < beads.count; i++) {
        const phi = tau * i * 0.381966;
        const u = Math.abs(Math.sin(i * 12.7));
        const y = bottom + (0.13 + 0.78 * u) * (top - bottom);
        const radius = radiusAt(p, y) + 0.181;
        const size = 0.017 + 0.047 * Math.abs(Math.cos(i * 148)) ** 6;
        point.position.set(Math.sin(phi) * radius, y, Math.cos(phi) * radius);
        point.scale.set(size, size * 1.36, size);
        point.updateMatrix();
        beads.setMatrixAt(i, point.matrix);
    }
    return beads;
}

export function garnishPose(id: GarnishId, rim: number, top: number, phi: number) {
    if (id === "cherry" || id === "olive") return new T.Vector3(0, top + 0.112, 0);
    if (id === "rosemary") {
        // Rest the long sprig against the inner rim. Leave space for its
        // inclined stem and needles and keep its cut end down in the glass.
        const r = Math.max(0, rim - 1.15);
        return new T.Vector3(Math.cos(phi) * r, top - 1.42, Math.sin(phi) * r);
    }
    const herb = id === "mint" || id === "basil";
    const r = herb || id === "cinnamon" ? rim * 0.54 : rim;
    const height = herb ? 0.86 : id === "twist" ? 0.44 : id === "cinnamon" ? -0.84 : 0.74;
    return new T.Vector3(Math.cos(phi) * r, top + height, Math.sin(phi) * r);
}

export function garnishRotation(id: GarnishId, phi: number) {
    if (id === "olive" || id === "cherry") return new T.Euler(0, -phi - 0.24, 0);
    if (id === "rosemary" || id === "cinnamon") return new T.Euler(0.04, -phi, -0.36, "YXZ");
    return new T.Euler(0.19, -phi, -0.27);
}

export class Vessel {
    readonly group = new T.Group();
    readonly liquid: Liquid;
    readonly ice: Ice;
    readonly kind: Receptacle;
    readonly id: VesselId;
    readonly top: number;
    readonly radius: number;
    private readonly studio: Studio;
    private readonly foods = new T.Group();
    private solidsGroup?: T.Group;
    private solidsKey = "";
    private garnishKey = "";
    private rim?: T.InstancedMesh<T.DodecahedronGeometry, T.Material>;
    private rimKind?: VesselView["rim"];
    private rimFraction?: number;
    private frost?: T.InstancedMesh<T.SphereGeometry, T.MeshStandardMaterial>;

    constructor(s: Studio, id: VesselId, kind: Receptacle) {
        this.studio = s;
        this.id = id;
        this.kind = kind;
        const p = profiles[kind];
        this.top = p.at(-1)![0];
        this.radius = p.at(-1)![1];
        this.liquid = new Liquid(p);
        this.ice = new Ice(p);
        if (kind === "punch-bowl") this.group.scale.setScalar(0.56);
        this.group.add(vessel(kind, s), this.liquid.group, this.ice.group, this.foods);
    }

    update(frame: Frame) {
        const v = frame.vessels[this.id];
        const target = frame.destination === this.id;
        const wave = target ? frame.agitation : 0;
        this.liquid.update(v, frame.now, wave);
        const solidsKey = v.solids?.length ? JSON.stringify([v.solids, v.crushed]) : "";
        if (solidsKey !== this.solidsKey) {
            this.solidsKey = solidsKey;
            if (this.solidsGroup) this.studio.release(this.solidsGroup);
            this.solidsGroup = undefined;
            if (v.solids?.length) {
                const p = profiles[this.kind];
                const floor = p[0]![0];
                this.solidsGroup = solids(this.studio, v.solids, !!v.crushed, radiusAt(p, floor + 0.94));
                this.solidsGroup.position.y = floor;
                this.group.add(this.solidsGroup);
            }
        }
        if (this.solidsGroup && wave) this.solidsGroup.rotation.y += frame.dt * wave * 1.94;
        const garnishKey = v.garnish?.join(",") ?? "";
        if (garnishKey !== this.garnishKey) {
            this.studio.release(this.foods);
            this.group.add(this.foods);
            this.garnishKey = garnishKey;
            for (const [i, id] of (v.garnish ?? []).entries()) {
                const food = garnish(this.studio, id, true, this.radius);
                const phi = i * 2.43 - 0.17;
                food.position.copy(garnishPose(id, this.radius, this.top, phi));
                food.rotation.copy(garnishRotation(id, phi));
                this.foods.add(food);
            }
        }
        for (const [i, id] of (v.garnish ?? []).entries()) {
            if (id !== "powder" && id !== "bitters") continue;
            const garnish = this.foods.children[i]!;
            const spread = target && frame.cue?.action === "garnish" ? ramp(frame.progress, 0.47, 0.69) : 1;
            const r = radiusAt(profiles[this.kind], this.liquid.top) * spread;
            garnish.position.set(0, this.liquid.top + 0.036, 0);
            garnish.rotation.set(0, i * 0.83, 0);
            garnish.scale.set(r, 1, r);
        }
        if (v.rim !== this.rimKind || v.rimFraction !== this.rimFraction) {
            if (this.rim) this.studio.release(this.rim);
            this.rim = undefined;
            this.rimKind = v.rim;
            this.rimFraction = v.rimFraction;
            if (v.rim) {
                const mat = new T.MeshStandardMaterial({ color: v.rim === "salt" ? "#fcfbf6" : "#efcd91", roughness: 0.36 });
                this.rim = coating(mat, this.radius + 0.047, this.top, v.rimFraction ?? 1);
                this.group.add(this.rim);
            }
        }
        if (v.chilled && !this.frost) {
            this.frost = condensation(this.kind);
            this.group.add(this.frost);
        }
        const chilling = target && frame.cue?.action === "chill";
        if (this.frost) {
            this.frost.visible = !!v.chilled;
            this.frost.count = Math.ceil(this.frost.instanceMatrix.count * (chilling ? ramp(frame.progress, 0.5, 0.89) : 1));
        }
        if (this.rim) this.rim.count = Math.ceil(this.rim.instanceMatrix.count * (target && frame.cue?.action === "rim" ? ramp(frame.progress, 0.5, 0.69) : 1));
        // Temporary chilling ice is removed before building the drink.
        const temporary = chilling && !v.iceMl && !v.ml && frame.progress > 0.12 && frame.progress < 0.83;
        const loose = looseIce(v);
        const iceMl = temporary ? Math.min(v.capacity * 0.33, 66) * (1 - ramp(frame.progress, 0.7, 0.83)) : (loose.iceMl ?? 0);
        const settling = this.ice.update(
            temporary ? "cube" : (loose.ice ?? "cube"),
            iceMl,
            // Strained liquid leaves the ice on the floor of the vessel.
            v.ml > 0 ? this.liquid.top : profiles[this.kind][0]![0],
            frame.dt,
            frame.now,
            wave,
            temporary || (target && frame.cue?.action === "ice"),
            temporary ? undefined : loose.iceMix,
        );
        return settling || !!v.bubbles;
    }
}
