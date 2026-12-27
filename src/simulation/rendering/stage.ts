import * as T from "three";
import { Studio } from "@/simulation/rendering/studio";
import { halfPi, part, ring, tau, texture } from "@/simulation/rendering/geometry";
import { profiles, radiusAt, iceRadius } from "@/simulation/rendering/profiles";
import { crystals } from "@/simulation/rendering/ice";
import type { CounterMaps } from "./counterMaps";
import { counter } from "@/simulation/rendering/counter";
import { cap } from "@/simulation/rendering/glassware";
import { bottle, garnish, rimDish, saucer } from "@/simulation/rendering/ingredients";
import { posePress, strainers, utensil } from "@/simulation/rendering/tools";
import { Vessel, garnishPose, garnishRotation } from "@/simulation/rendering/vessel";
import { Liquid } from "@/simulation/rendering/liquid";
import { Stream } from "@/simulation/rendering/stream";
import { activeTool, squeeze, stations, usingPress, type Anchor, type Controls } from "@/simulation/rendering/interaction";
import { clamp, pouring, pourPose, ramp, type Frame } from "@/simulation/rendering/motion";
import type { Action, SceneItem, ToolId, VesselId } from "@/simulation/rendering/types";

interface ObjectOnBar {
    model: T.Group;
    shade: T.Mesh;
    key: string;
    home: T.Vector3;
    spin: T.Euler;
    top: number;
    radius: number;
    vessel?: Vessel;
    fill?: Liquid;
    solid?: boolean;
}

const up = new T.Vector3(0, 1, 0);
const aimPoint = new T.Vector3();

function pourHeight(action: Action) {
    return action === "doubleStrain" ? 10.4 : action === "strain" ? 6.7 : 4.68;
}

function pourAngle(f: Frame) {
    return T.MathUtils.degToRad(pourPose(f.source));
}

// The stage owns only graphical objects. A complete current snapshot may be
// supplied after undo, a context change or a page transition.
export class Stage {
    private readonly s: Studio;
    private readonly objects = new Map<SceneItem, ObjectOnBar>();
    private readonly stream = new Stream();
    private readonly overflow = new Stream();
    private readonly target = new T.Group();
    private readonly picker = new T.Raycaster();
    private readonly sieve: T.Group;
    private readonly coverShade: T.Mesh;
    private carried?: ReturnType<typeof crystals>;
    private iceKind = "";
    private cover?: T.Group;
    private coverId?: ToolId;
    private trim?: T.Group;
    private trimKey = "";
    private seasoning?: ReturnType<typeof rimDish>;
    private vesselIds: VesselId[] = [];
    private projection: T.Vector3 = new T.Vector3();
    private pickup?: { item: SceneItem; position: T.Vector3 };

    constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, maps: CounterMaps) {
        const s = (this.s = new Studio(canvas, gl));
        counter(s, maps);
        this.coverShade = s.contact(3.31);
        this.sieve = utensil("fine", s);
        s.scene.add(this.stream.group, this.overflow.group, this.target, this.sieve);
        const mat = new T.MeshBasicMaterial({ color: "#ffcf8b", transparent: true, opacity: 0.77, depthWrite: false });
        ring(this.target, mat, 0.041, 1, 0.011, 72);
        const glow = texture(128, 128, (ctx) => {
            const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
            g.addColorStop(0, "#ecad4b00");
            g.addColorStop(0.49, "#f5bb6722");
            g.addColorStop(0.67, "#f5b2574c");
            g.addColorStop(1, "#e8903000");
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, 128, 128);
        });
        part(this.target, new T.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: T.AdditiveBlending }), new T.PlaneGeometry(3, 3)).rotation.x =
            -halfPi;
        this.picker.layers.enableAll();
    }

    resize(w: number, h: number) {
        this.s.resize(w, h);
    }

    portrait(ctx: CanvasRenderingContext2D, still: Frame, current: Frame, controls: Controls) {
        const { width, height, renderer } = this.s;
        // WebGL discards the drawing buffer after presentation. Copy the new
        // square view synchronously, then restore the live viewport before paint.
        try {
            this.resize(ctx.canvas.width, ctx.canvas.height);
            this.render(still, { yaw: 0, elevation: 0 });
            ctx.drawImage(renderer.domElement, 0, 0, ctx.canvas.width, ctx.canvas.height);
        } finally {
            this.resize(width, height);
            this.render({ ...current, dt: 0 }, controls);
        }
    }

    hit(x: number, y: number): SceneItem | undefined {
        const { camera, width, height } = this.s;
        this.picker.setFromCamera(new T.Vector2((x / width) * 2 - 1, 1 - (y / height) * 2), camera);
        const models = Array.from(this.objects.values())
            .filter((o) => o.model.visible)
            .map((o) => o.model);
        for (const hit of this.picker.intersectObjects(models, true)) {
            let part: T.Object3D | null = hit.object;
            while (part && part.visible && !part.userData.item) part = part.parent;
            if (part?.userData.item) return part.userData.item;
        }
        return undefined;
    }

    private ensure(item: SceneItem, key: string, build: () => Pick<ObjectOnBar, "model" | "top" | "radius" | "vessel" | "fill" | "solid">) {
        const old = this.objects.get(item);
        if (old?.key === key) return old;
        if (old) {
            this.s.release(old.model);
            this.s.release(old.shade);
        }
        const obj = build();
        const model = obj.model;
        model.userData.item = item;
        this.s.scene.add(model);
        const glass = item === "mixing" || (item === "glass" && !["copper-mug", "tiki", "julep-cup", "coconut"].includes(key));
        const record = { ...obj, key, shade: this.s.contact(item === "bottle" ? 3.91 : Math.min(obj.radius, 4.19), glass), home: new T.Vector3(), spin: new T.Euler() };
        this.objects.set(item, record);
        return record;
    }

    private arrange(f: Frame) {
        const s = this.s;
        const work = stations(f);
        this.vesselIds = ["glass", "jigger", ...work];
        for (const item of this.objects.values()) {
            item.model.visible = false;
            item.shade.visible = false;
        }
        for (const id of this.vesselIds) {
            const kind = id === "glass" ? f.glass : id;
            const o = this.ensure(id, kind, () => {
                const v = new Vessel(s, id, kind);
                return { model: v.group, vessel: v, top: v.top * v.group.scale.y, radius: v.radius * v.group.scale.x };
            });
            if (id === "glass") o.home.set(0, 0, 3.88);
            else if (id === "jigger") o.home.set(-11.7, 0, 3.85);
            else {
                if (work.length > 1 && work.includes("blender")) {
                    if (id === "blender") o.home.set(22.42, 0, -7.08);
                    else if (work.filter((v) => v !== "blender")[0] === id) o.home.set(10.54, 0, -3.44);
                    else o.home.set(-10.68, 0, -10);
                } else if (work.indexOf(id) === 0) o.home.set(id === "blender" ? 13.8 : 12.15, 0, -4);
                else o.home.set(23.1, 0, -6.38);
                o.spin.y = id === "blender" ? 1.07 : 0;
            }
            o.model.visible = true;
        }
        const b = f.bottle;
        const source = this.ensure("bottle", [b?.name, b?.kind, b?.abv, b?.color].join(":"), () => {
            const shape = bottle(s, b ?? { name: "", color: "#ede3c6" });
            const fill = new Liquid(shape.p);
            shape.group.add(fill.group);
            return { model: shape.group, top: shape.mouth, radius: shape.radius, solid: shape.solid, fill };
        });
        source.home.set(-22.3, 0, -6.2);
        source.model.visible = true;
        const ice = this.ensure("ice", f.ice ?? "cube", () => ({ model: saucer(s, f.ice ?? "cube"), radius: 4.86, top: 4.8 }));
        ice.model.visible = true;
        // A single block or sphere leaves its tray during transfer.
        ice.model.children.at(-1)!.visible = !((f.ice === "block" || f.ice === "sphere") && f.cue?.action === "ice" && f.progress > 0.054);
        ice.home.set(-21.9, 0, 8.63);
        const trim = this.ensure("garnish", f.garnish ?? "lime", () => ({ model: saucer(s, undefined, f.garnish ?? "lime"), radius: 4.59, top: 3.19 }));
        trim.model.visible = true;
        trim.model.children.at(-1)!.visible = true;
        trim.home.set(21.22, 0, 8.56);
        const tool = activeTool(f);
        if (this.objects.get("tool")?.key !== tool) {
            const base = this.ensure("tool", tool, () => ({ model: utensil(tool, s), radius: 6.34, top: 1.56 }));
            const flat = strainers.has(tool) || tool === "press" || tool === "smoker";
            base.spin.set(flat ? 0 : halfPi, 0, flat ? 0 : -halfPi);
            base.model.rotation.copy(base.spin);
            const bounds = new T.Box3().setFromObject(base.model);
            const center = bounds.getCenter(new T.Vector3());
            base.home.set(-center.x, 0.06 - bounds.min.y, 12.86 - center.z);
        }
        this.objects.get("tool")!.model.visible = true;
        if (tool === "press" && !usingPress(f)) posePress(this.objects.get("tool")!.model, undefined, 0, 0);
        for (const o of this.objects.values()) {
            if (!o.model.visible) continue;
            o.model.position.copy(o.home);
            o.model.rotation.copy(o.spin);
            if (o.model.userData.item === "tool") o.model.scale.setScalar(1);
            o.shade.visible = true;
            o.shade.position.set(o.home.x, 0.006, o.home.z);
        }
        this.stream.group.visible = false;
        this.overflow.group.visible = false;
        this.sieve.visible = false;
        this.coverShade.visible = false;
        if (this.carried) this.carried.visible = false;
        if (this.trim) this.trim.visible = false;
        if (this.seasoning) this.seasoning.group.visible = false;
        if (this.cover) this.cover.visible = false;
    }

    private camera(f: Frame, c: Controls) {
        const s = this.s,
            glass = this.objects.get("glass")!;
        const isTop = f.view === "top";
        const elev = clamp((isTop ? 1.197 : 0.303) + c.elevation, 0.119, 1.475);
        const focus = f.finished ? ramp(f.progress, 0, 0.93) : f.view === "close" && !f.active ? 0.78 : 0;
        const destination = this.objects.get(f.finished ? "glass" : f.destination)!;
        const extra = Math.max(0, this.objects.get("bottle")!.top - 27);
        // In the rear row the tall blender rim is much closer to the
        // overhead camera than its foot. Include the projected rim as well.
        const rearBlender = isTop && this.vesselIds.length > 3 && this.vesselIds.includes("blender");
        const aim = new T.Vector3(0, isTop ? 3.8 : 12.14 + extra * 0.54, rearBlender ? -1.5 : 1.24);
        const garnishes = f.vessels[f.finished ? "glass" : f.destination].garnish;
        const decorated = garnishes?.length;
        const tall = garnishes?.some((id) => id === "rosemary" || id === "pineapple");
        aim.lerp(aimPoint.copy(destination.home).addScaledVector(up, destination.top * 0.5 + (tall ? 2.5 : decorated ? 1.5 : f.finished ? 1 : 0)), focus);
        const push = f.cue && pouring.has(f.cue.action) ? f.lifted : 0;
        const action = f.cue?.action;
        const high = action === "shake" || action === "dryShake" || action === "muddle" || action === "stir" || action === "ice" || action === "garnish" || action === "express";
        let clearance = high ? 4.7 * f.lifted : 0;
        if (push) {
            // Fit the donor's raised base as well as the destination rim.
            // At steep angles the bottle base can be taller than the blender.
            const donor = this.objects.get(f.source)!;
            const reach = destination.top + (usingPress(f) ? 17 : pourHeight(action!) + Math.max(0, -Math.cos(pourAngle(f))) * donor.top + 4.12);
            clearance = push * Math.max(reach - 28.2, action === "doubleStrain" ? 9 : 1.24 + Math.max(0, destination.top - 9) * 0.36);
        }
        const large = f.source === "bottle" && destination.home.x < 0 && !usingPress(f);
        aim.y += clearance * 0.66;
        aim.x += destination.home.x * push * (large ? 0.54 : 0.18);
        const height = Math.max(isTop ? 48 : 42.25 + extra, 66.5 / s.camera.aspect) * (rearBlender ? 1.16 : 1) + clearance * 0.98 + push * (large ? 6 : 0);
        const close = Math.max(tall ? 20.9 : decorated ? 17.7 : 15, destination.top * 1.52 + (tall ? 2.25 : 1), (destination.radius * 2 + (tall ? 9.3 : 6)) / s.camera.aspect);
        const size = height * (1 - focus) + close * focus;
        const d = size / (2 * Math.tan(T.MathUtils.degToRad(s.camera.fov * 0.5)));
        s.camera.position.setFromSphericalCoords(d, halfPi - elev, c.yaw);
        s.camera.position.add(aim);
        s.camera.lookAt(aim);
        s.camera.updateMatrixWorld();
        if (focus > 0.3 && destination === glass) this.objects.get("tool")!.model.visible = false;
        if (f.finished && focus > 0.53) for (const [id, o] of this.objects) if (id !== "glass") o.model.visible = false;
    }

    private lid(f: Frame) {
        const opener = this.objects.get("shaker");
        const blend = f.cue?.action === "blend";
        const shaker = blend ? this.objects.get("blender") : opener;
        if (!shaker?.model.visible) return;
        const id = blend ? "blender" : f.tool === "cobbler" || f.tool === "french" ? f.tool : "boston";
        if (this.coverId !== id) {
            if (this.cover) this.s.release(this.cover);
            this.cover = cap(id, this.s);
            this.coverId = id;
            this.s.scene.add(this.cover);
        }
        const cover = this.cover!;
        const seated = blend || f.cue?.action === "shake" || f.cue?.action === "dryShake";
        const lift = seated ? ramp(f.lifted, 0, 0.9) : 0;
        cover.visible = this.vesselIds.length === 3 || !!seated;
        if (!cover.visible) return;
        const boston = id === "boston";
        const crowded = this.vesselIds.length > 3 || blend;
        const offset = crowded ? new T.Vector3(shaker.home.x, shaker.top + 11, shaker.home.z - 4) : new T.Vector3(22.54, boston ? 12.22 : 0.31, -5.23);
        if (crowded && lift < 0.05) {
            cover.visible = false;
            return;
        }
        this.coverShade.visible = !crowded && lift === 0;
        this.coverShade.position.set(offset.x, 0.008, offset.z);
        const actual = shaker.model.localToWorld(new T.Vector3(0, shaker.top, 0));
        cover.position.lerpVectors(offset, actual, lift);
        cover.position.y += Math.sin(Math.PI * lift) * (crowded ? 0 : 7);
        cover.rotation.set(
            shaker.model.rotation.x * lift,
            shaker.model.rotation.y * lift,
            shaker.model.rotation.z * lift + (boston ? (crowded ? 0 : Math.PI * (1 - lift)) - 0.09 * lift : 0),
        );
    }

    private transfer(f: Frame, target: ObjectOnBar) {
        if (usingPress(f)) {
            const tool = this.objects.get("tool")!.model;
            const pressure = squeeze(f);
            const lift = f.lifted;
            const bowl = target.home.clone().addScaledVector(up, target.top + 6.84);
            tool.position.lerp(bowl, lift);
            tool.position.y += Math.sin(lift * Math.PI) * (target.top * 0.71 + 6);
            tool.rotation.set(0.012 * pressure, (target.home.x > 2 ? Math.PI + 0.24 : -0.24) * lift, 0.043 * lift);
            posePress(tool, f.bottle!.color, lift, pressure);
            if (f.flowing) this.flow(f, target, tool.localToWorld(new T.Vector3(0, -2.59, 0)), 0.26 + 0.47 * pressure);
            return;
        }
        const donor = this.objects.get(f.source)!;
        const action = f.cue!.action;
        const filtering = action === "strain" || action === "doubleStrain";
        const double = action === "doubleStrain";
        const sign = donor.home.x < target.home.x ? 1 : -1;
        const lift = f.lifted;
        const tilt = pourAngle(f) * -sign;
        const lip = new T.Vector3(sign * donor.radius, donor.top, 0);
        const from = target.home.clone().add(new T.Vector3(-sign * 1.1, target.top + pourHeight(action), 0));
        const yaw = filtering ? -sign * 0.46 : 0;
        const home = from.clone().sub(lip.clone().applyEuler(new T.Euler(0, yaw, tilt)));
        const pickup = this.pickup?.item === f.source ? this.pickup.position : donor.home;
        donor.model.position.lerpVectors(pickup, home, lift);
        if (lift === 1) this.pickup = undefined;
        donor.model.position.y += Math.sin(lift * Math.PI) * 8;
        donor.model.rotation.z = tilt * lift;
        donor.model.rotation.y = yaw * lift;
        if (filtering) {
            const strainer = this.objects.get("tool")!.model;
            strainer.position.copy(donor.model.localToWorld(new T.Vector3(0, donor.top + 0.19, 0)));
            strainer.rotation.copy(donor.model.rotation);
            strainer.rotateY((sign === 1 ? Math.PI : 0) + 0.97 * sign);
            if (double) {
                this.sieve.visible = true;
                this.sieve.position.copy(target.home).addScaledVector(up, target.top + 4.6);
            }
        }
        if (action === "layer") {
            const spoon = this.objects.get("tool")!.model;
            const h = Math.max(target.top - 1.95, target.vessel!.liquid.top * target.model.scale.y - 0.42);
            spoon.rotation.set(0.34, -0.28, -0.91);
            spoon.position
                .copy(target.home)
                .addScaledVector(up, h)
                .sub(new T.Vector3(0, 1.89, 0).applyEuler(spoon.rotation));
        }
        if (!f.flowing) return;
        const start = donor.model.localToWorld(lip.divideScalar(donor.model.scale.y));
        this.flow(f, target, start, action === "layer" ? 0.48 : 1, donor.solid);
    }

    private flow(f: Frame, target: ObjectOnBar, start: T.Vector3, weight: number, solid = false) {
        const end = target.home.clone().addScaledVector(up, target.vessel!.liquid.top * target.model.scale.y + 0.06);
        if (f.cue?.action === "layer") end.y = Math.max(end.y, target.top - 1.95);
        const color = f.source === "bottle" ? (f.bottle?.color ?? "#fbf2bc") : f.vessels[f.source].color;
        this.stream.draw(start, end, color, f.now, f.flowing * weight, solid);
        if ((f.cue?.overflow ?? 0) > 0 && f.progress > 0.44) {
            const edge = target.home.clone().add(new T.Vector3(-target.radius * 0.47, target.top, target.radius * 0.91));
            this.overflow.draw(edge, edge.clone().add(new T.Vector3(-0.99, -target.top, 1.24)), color, f.now, f.flowing * 0.6);
        }
    }

    private shake(f: Frame, container: ObjectOnBar) {
        const pivot = new T.Vector3(0, container.top * 0.814, 0);
        const model = container.model;
        const t = f.now * 0.022,
            move = ramp(f.lifted, 0.51, 1);
        model.rotation.set(0.18 * move * Math.sin(t), 0, move * (1.12 + 0.23 * Math.sin(t + 0.21)));
        model.position.copy(container.home).add(pivot).sub(pivot.clone().applyEuler(model.rotation));
        model.position.x += move * (-7 + 4.1 * Math.sin(t));
        model.position.y += move * (3.67 + 2.32 * Math.cos(t));
        model.position.z -= move * 2.4;
    }

    private mixing(f: Frame, o: ObjectOnBar) {
        const tool = this.objects.get("tool")!;
        const muddle = f.cue?.action === "muddle";
        const angle = f.now * 0.011;
        const p = profiles[o.vessel!.kind],
            scale = o.model.scale.y;
        const standOff = muddle ? 1.93 : 1.18;
        let min = p[0]![0];
        while (min < o.top / scale && radiusAt(p, min) * scale < standOff) min += 0.17;
        const bottom = min * scale + 0.15;
        const radius = Math.max(0, Math.min(muddle ? 0.32 : 1.91, radiusAt(p, (bottom + 0.56) / scale) * scale - standOff));
        const depth = muddle ? Math.min(o.top - bottom, 2.98) * Math.abs(Math.sin(angle)) : 0.11;
        const dip = ramp(f.progress, 0.2, 0.34) * (1 - ramp(f.progress, 0.69, 0.81));
        const lift = ramp(f.progress, 0.01, 0.2) * (1 - ramp(f.progress, 0.81, 0.99));
        const y = (o.top + 2.8) * (1 - dip) + (bottom + depth) * dip;
        const tip = o.home.clone().add(new T.Vector3(radius * Math.sin(angle) * dip, y, radius * Math.cos(angle) * dip));
        tool.model.position.lerp(tip, lift);
        tool.model.position.y += Math.sin(lift * Math.PI) * (o.top + 1.13);
        tool.model.rotation.set(0.031 * Math.cos(angle) * dip, angle, -0.048 * dip);
        tool.model.quaternion.slerp(new T.Quaternion().setFromEuler(tool.spin), 1 - lift);
    }

    private addIce(f: Frame, o: ObjectOnBar) {
        const tool = this.objects.get("tool")!.model;
        const kind = f.ice ?? "cube";
        const width = iceRadius(kind);
        if (this.iceKind !== kind) {
            if (this.carried) this.s.release(this.carried);
            this.iceKind = kind;
            this.carried = crystals(kind, kind === "crushed" ? 9 : 1);
            const dummy = new T.Object3D();
            for (let i = 0; i < this.carried.count; i++) {
                dummy.position.set(i ? 1.59 * Math.cos(i * 2.41) : 0, i ? 0.25 : 0, i ? 1.59 * Math.sin(i * 2.41) : 0);
                dummy.scale.setScalar(width);
                dummy.rotation.set(0.24 * i, 0.174, 0.31 * i);
                dummy.updateMatrix();
                this.carried.setMatrixAt(i, dummy.matrix);
            }
            this.s.scene.add(this.carried);
        }
        const travel = ramp(f.progress, 0.067, 0.465) * (1 - ramp(f.progress, 0.57, 0.91));
        const pickup = this.objects.get("ice")!.home.clone().addScaledVector(up, kind === "block" ? width * 0.8 + 0.38 : 3.17);
        const drop = o.home.clone().addScaledVector(up, o.top + 2.61);
        const grip = pickup.lerp(drop, travel);
        grip.y += Math.sin(Math.PI * travel) * 6.58;
        tool.position.copy(grip);
        tool.rotation.set(0.21, 0, -0.91);
        if (kind === "crushed") {
            tool.rotation.z = -1.37;
            tool.rotation.x = -0.82 - f.lifted * 0.65;
            tool.position.sub(new T.Vector3(0, 6.3, 0).applyEuler(tool.rotation));
        } else tool.scale.x = width / 2.17;
        this.carried!.visible = f.progress > 0.054 && f.progress < 0.5;
        this.carried!.position.copy(grip);
    }

    private addTrim(f: Frame, target: ObjectOnBar) {
        const aid = f.cue?.action;
        const id = aid === "express" ? "twist" : (f.garnish ?? "lime");
        const scattering = id === "powder" || id === "bitters";
        if (this.trimKey !== id) {
            if (this.trim) this.s.release(this.trim);
            this.trim = garnish(this.s, id, !scattering, target.vessel!.radius);
            this.trimKey = id;
            this.s.scene.add(this.trim);
        }
        const food = this.trim!,
            tray = this.objects.get("garnish")!;
        if (scattering) {
            const lift = ramp(f.progress, 0.055, 0.38) * (1 - ramp(f.progress, 0.71, 0.965));
            const spray = ramp(f.progress, 0.35, 0.45) * (1 - ramp(f.progress, 0.62, 0.705));
            const tip = new T.Vector3(0, id === "powder" ? 1.6 : 2.51, 0);
            const aim = target.home.clone().add(new T.Vector3(Math.sin(f.progress * 39) * spray * 0.82, target.top + 2.31, 0.12));
            food.visible = lift > 0;
            tray.model.children.at(-1)!.visible = !food.visible;
            food.rotation.set(0.09 * lift, 0, lift * (2.51 + 0.123 * Math.sin(f.now * 0.031)));
            food.position.lerpVectors(tray.home.clone().addScaledVector(up, 2.58), aim.clone().sub(tip.clone().applyEuler(food.rotation)), lift);
            food.position.y += Math.sin(Math.PI * lift) * 6.1;
            if (spray) {
                const end = aim.clone();
                end.y = target.vessel!.liquid.top * target.model.scale.y + 0.027;
                this.stream.draw(food.localToWorld(tip), end, id === "powder" ? "#805027" : "#af481e", f.now, spray * (id === "powder" ? 0.17 : 0.38), true);
            }
            return;
        }
        const zest = aid === "express";
        const p = ramp(f.progress, zest ? 0.24 : 0.13, zest ? 0.56 : 0.5);
        const index = Math.max(0, (f.vessels[f.destination].garnish?.length ?? 0) - Number(f.progress >= 0.502));
        const phi = index * 2.43 - 0.17;
        const end = garnishPose(id, target.vessel!.radius, target.vessel!.top, phi).multiplyScalar(target.model.scale.y).add(target.home);
        if (zest) end.set(target.home.x, target.top + 5.36, target.home.z);
        const pinch = zest ? ramp(f.progress, 0.55, 0.64) * (1 - ramp(f.progress, 0.79, 0.9)) : 0;
        food.visible = zest ? f.progress > 0.24 && f.progress < 0.91 : f.progress >= 0.11 && f.progress < 0.502;
        food.position.lerpVectors(tray.home.clone().addScaledVector(up, 1.83), end, p);
        food.position.y += Math.sin(p * Math.PI) * (target.top * 0.39 + 3.5);
        food.rotation.copy(garnishRotation(id, phi));
        food.rotation.y += pinch * Math.sin(f.progress * 31) * 0.58;
        food.scale.set(1 - 0.28 * pinch, 1 - 0.38 * pinch, 1);
        const tool = this.objects.get("tool")!;
        const model = tool.model;
        const grip = food.position.clone();
        const rot = new T.Euler(-0.12, -0.12, -1.14);
        let lift = ramp(f.progress, 0.02, 0.12) * (1 - ramp(f.progress, 0.51, 0.86));
        if (zest) {
            if (pinch) this.stream.draw(food.position, target.home.clone().addScaledVector(up, target.top - 0.53), "#fff2ac", f.now, pinch * 0.6, true);
            lift = ramp(f.progress, 0.01, 0.11) * (1 - ramp(f.progress, 0.25, 0.48));
            rot.set(0.37, 0.07, -1.37);
            grip.copy(tray.home).add(new T.Vector3(1.93 - 3.82 * ramp(f.progress, 0.12, 0.24), 3.14, 0));
            grip.sub(new T.Vector3(0, 13, 0).applyEuler(rot));
        } else if (tool.key === "pick") {
            if ((id === "cherry" || id === "olive") && food.visible) model.visible = false;
            grip.sub(new T.Vector3(0, 3.2, 0).applyEuler(rot));
        } else {
            model.scale.x = 1 + lift * (id === "cherry" || id === "olive" ? 0.83 : -0.26);
        }
        model.position.lerp(grip, lift);
        model.position.y += Math.sin(lift * Math.PI) * (zest ? 3 : target.top * 0.46 + 4.17);
        model.quaternion.slerp(new T.Quaternion().setFromEuler(rot), lift);
        if (tool.key === "tweezers") model.rotateY(halfPi * lift);
    }

    private coatRim(f: Frame, glass: ObjectOnBar) {
        if (!this.seasoning) {
            this.seasoning = rimDish(this.s);
            this.s.scene.add(this.seasoning.group);
        }
        const { group, grains } = this.seasoning;
        const state = f.vessels[f.destination];
        const turn = ramp(f.progress, 0.02, 0.356) * (1 - ramp(f.progress, 0.706, 0.986));
        const reach = ramp(turn, 0.22, 0.77);
        const size = ((glass.radius + 1.19) / 4.42) * reach;
        group.visible = reach > 0.01;
        group.position.copy(glass.home);
        group.scale.set(size, reach, size);
        grains.color.set(state.rim === "sugar" ? "#dfa967" : "#ffffff");
        const center = new T.Vector3(0, glass.top * 0.5, 0);
        const dip = ramp(f.progress, 0.36, 0.46) * (1 - ramp(f.progress, 0.66, 0.72));
        const roll = ramp(f.progress, 0.4, 0.68);
        const extraTilt = state.rimFraction === 0.5 ? 0.082 * dip : 0;
        glass.model.rotation.set(extraTilt, Math.sin(roll * Math.PI) * 0.4, Math.PI * turn);
        glass.model.position.copy(glass.home).add(center).sub(center.clone().applyEuler(glass.model.rotation));
        glass.model.position.y += turn * 2.64 - dip * 1.32 + Math.sin(turn * Math.PI) * (glass.radius + 2.8) + extraTilt * glass.radius;
    }

    private operate(f: Frame, c: Controls) {
        const o = this.objects.get(f.destination)!;
        const action = f.cue?.action;
        if (action === "shake" || action === "dryShake") this.shake(f, o);
        if (action === "blend") o.model.rotation.z = 0.014 * Math.cos(f.now * 0.096) * f.lifted;
        if (action === "stir" || action === "muddle") this.mixing(f, o);
        if (action === "express" || action === "garnish") this.addTrim(f, o);
        if (action === "ice") this.addIce(f, o);
        if (action === "rim") this.coatRim(f, o);
        if (action === "chill") {
            o.model.rotation.y = Math.sin(f.progress * tau * 2) * f.lifted * 0.31;
            o.model.position.y += f.lifted * 0.46;
        }
        if (action && pouring.has(action)) this.transfer(f, o);
        this.lid(f);
        const drag = c.drag;
        if (drag && !f.cue?.live) {
            const item = this.objects.get(drag.item);
            if (!item) return;
            const position = this.projection
                .copy(item.home)
                .addScaledVector(up, item.top * 0.46)
                .project(this.s.camera);
            position.set((drag.x * 2) / this.s.width - 1, 1 - (drag.y * 2) / this.s.height, position.z).unproject(this.s.camera);
            item.model.position.copy(position).addScaledVector(up, -item.top * 0.46);
            item.model.position.y = Math.max(1.31, item.model.position.y);
            this.pickup = { item: drag.item, position: item.model.position.clone() };
        } else if (!drag) this.pickup = undefined;
    }

    private anchors(f: Frame): Anchor[] {
        const s = this.s;
        const anchors: Anchor[] = [];
        for (const [item, o] of this.objects) {
            if (!o.model.visible || (f.finished && item !== "glass")) continue;
            const p = this.projection.copy(o.home);
            if (item === "tool") p.set(0, 0.1, 12.91);
            const top = p.clone().addScaledVector(up, o.top);
            const width = p.clone();
            width.x += item === "bottle" ? 4.01 : o.radius;
            width.project(s.camera);
            p.project(s.camera);
            top.project(s.camera);
            if (Math.abs(p.x) > 1 || p.y < -1.1) continue;
            const radius = Math.abs(width.x - p.x) * s.width * 0.5;
            const y = (1 - p.y) * s.height * 0.5;
            anchors.push({ item, x: (p.x + 1) * s.width * 0.5, y: f.finished ? Math.min(y + radius * 0.27, s.height - 34) : y, mouth: (1 - top.y) * s.height * 0.5, radius });
        }
        return anchors;
    }

    render(f: Frame, c: Controls) {
        if (!this.s.width) return { anchors: [], moving: false };
        this.arrange(f);
        this.camera(f, c);
        let moving = false;
        this.operate(f, c);
        for (const [id, o] of this.objects) {
            if (!o.model.visible) {
                o.shade.visible = false;
                continue;
            }
            if (o.vessel) moving = o.vessel.update(f) || moving;
            if (o.fill) {
                const data = f.bottle;
                // The illustrated bottle is backed by the simulated dose only.
                // It is not an indication of stock or commercial package size.
                const fraction = data && !o.solid ? clamp(0.78 - (data.usedMl ?? f.dispensed) / o.fill.nominal, 0.085, 0.78) : 0;
                o.fill.update({ ml: fraction, capacity: 1, color: data?.color ?? "#ffffff", opacity: data?.opacity }, f.now, 0);
            }
            if (id === "tool") {
                o.shade.position.set(0, 0.007, 12.86);
                o.shade.scale.set(1.57, 0.28, 1);
                o.shade.visible = !f.active && !c.drag;
            } else {
                o.shade.visible = o.model.position.y < 4;
                o.shade.scale.setScalar(clamp(1 - o.model.position.y / 5, 0.48, 1));
            }
        }
        const subject = this.objects.get(c.drag?.over ?? c.hover ?? f.target);
        this.target.visible = !!subject?.model.visible && !f.finished && !f.active && subject?.model.userData.item !== "tool";
        if (subject) {
            this.target.position.copy(subject.home);
            this.target.scale.setScalar(subject.fill ? 4.53 : Math.max(subject.radius + 0.48, 3.82));
        }
        this.s.render();
        return { anchors: this.anchors(f), moving };
    }

    dispose() {
        this.s.dispose();
        this.objects.clear();
    }
}
