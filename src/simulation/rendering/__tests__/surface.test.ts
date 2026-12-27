import { expect, test } from "vitest";
import { Matrix4, Vector3, type InstancedMesh, type ShaderMaterial } from "three";
import gear from "@catalog/gear.json";
import { profiles, frustum, level, capacity, radiusAt, iceCount, iceRadius, iceLayout, maxPieces, type Receptacle } from "@/simulation/rendering/profiles";
import { iceAmount, iceView } from "@/simulation/core/ice";
import { tiltedLevel } from "@/simulation/rendering/gravity";
import { cutSurface, capGeometry } from "@/simulation/rendering/surface";
import { cutaway } from "@/simulation/rendering/schematic";
import { Ice, iceClearance, iceFloor } from "@/simulation/rendering/ice";
import type { ToolId } from "@/simulation/rendering/types";

test.each(Object.values(gear.glasses))("$model keeps its catalog volume and has an increasing wall profile", (entry) => {
    const p = profiles[entry.model as Receptacle];
    expect(capacity(p)).toBeCloseTo(entry.capacity, 6);
    expect(p.every(([h, r], i) => r > 0 && h > (p[i - 1]?.[0] ?? 0))).toBe(true);
});

test.each(Object.keys(profiles))("%s recovers the amount poured even around a tapered bowl or reservoir", (name) => {
    const p = profiles[name as Receptacle];
    let previous = 0;
    for (const f of [0, 0.001, 0.04, 0.17, 0.29, 0.5, 0.84, 0.92, 0.999, 1]) {
        const y = level(p, f);
        expect(y).toBeGreaterThan(previous);
        previous = y;
        const below = p.filter(([height]) => height < y);
        below.push([y, radiusAt(p, y)]);
        expect(capacity(below)).toBeCloseTo(capacity(p) * f, 6);
    }
    expect(level(p, 1.23)).toBe(p.at(-1)![0]);
});

test("volume is the integral of the cross sections of a cone", () => {
    expect(frustum([0, 0], [3, 2])).toBeCloseTo(4 * Math.PI);
    expect(
        level(
            [
                [0, 0],
                [8, 4],
            ],
            0.125,
        ),
    ).toBeCloseTo(4);
});

test.each(["coupe", "flute", "absinthe", "martini", "shaker", "jigger", "punch-bowl"] as const)(
    "%s has a closed free surface under tilt with no vertices outside the walls",
    (id) => {
        const p = profiles[id];
        const geo = capGeometry(p);
        const point = new Vector3();
        for (const angle of [0, 0.08, 0.3, Math.PI * 0.5, 1.88, 2.58, Math.PI]) {
            const direction = new Vector3(0.6 * Math.sin(angle), Math.cos(angle), 0.8 * Math.sin(angle));
            let previous = -Infinity;
            for (const fraction of [0.02, 0.31, 0.75, 0.94]) {
                const h = tiltedLevel(p, direction, fraction);
                expect(h).toBeGreaterThan(previous);
                previous = h;
                cutSurface(p, direction, h, geo);
                expect(geo.drawRange.count).toBeGreaterThan(0);
                let error = 0;
                for (let i = 0; i < geo.drawRange.count; i++) {
                    point.fromBufferAttribute(geo.getAttribute("position"), geo.index!.getX(i));
                    const radius = Math.hypot(point.x, point.z);
                    error = Math.max(error, Math.abs(point.dot(direction) - h), radius - radiusAt(p, point.y));
                }
                expect(error).toBeLessThan(1e-4);
            }
        }
        geo.dispose();
    },
);

test("each tool is separately addressable including the reduced rendering mode", () => {
    const tools = Object.values(gear.utensils);
    expect(new Set(tools.map((tool) => tool.model)).size).toBe(tools.length);
    for (const tool of tools) expect(cutaway(tool.model as ToolId).d).toMatch(/^M/);
});

test.each(Object.keys(profiles))("%s keeps round ice within the tapered wall at every height", (id) => {
    const p = profiles[id as Receptacle];
    const [top, rim] = p.at(-1)!;
    for (const r of [0.55, 1.07, Math.min(rim * 0.8, (top - p[0]![0]) * 0.41)]) {
        const floor = iceFloor(p, r);
        expect(floor - r).toBeGreaterThanOrEqual(p[0]![0] - 1e-6);
        expect(floor).toBeLessThan(top);
        let overlap = 0;
        for (let i = 0; i <= 8; i++) {
            const y = floor + ((top - floor) * i) / 8;
            const offset = iceClearance(p, y, r);
            for (let a = -20; a <= 20; a++) {
                const h = y + r * Math.sin((a * Math.PI) / 40);
                if (h > top) continue;
                overlap = Math.max(overlap, offset + r * Math.cos((a * Math.PI) / 40) - radiusAt(p, h));
            }
        }
        expect(overlap).toBeLessThan(1e-6);
    }
});

test("the engine's three whole pieces and a scoop retain their distinct visual scales", () => {
    for (const kind of ["cube", "block", "sphere"] as const) {
        expect(iceCount(kind, iceAmount(kind))).toBe(1);
        expect(iceCount(kind, iceAmount(kind) * 2)).toBe(2);
    }
    expect(iceCount("cube", 80)).toBe(3);
    expect(iceCount("block", 65)).toBe(1);
    expect(iceCount("crushed", iceAmount("crushed"))).toBe(21);
    expect(iceRadius("block") * 1.58).toBeCloseTo(4, 1);
    expect(iceRadius("cube") * 1.58).toBeCloseTo(3, 1);
});

test("a single 65 ml block settles on the foot of an empty rocks glass without crossing its wall", () => {
    const ice = new Ice(profiles.rocks);
    const floor = profiles.rocks[0]![0];
    for (let i = 0; i < 120; i++) ice.update("block", 65, floor, 0.016, 16 * i, 0, i === 0);
    const mesh = ice.group.children[0]! as InstancedMesh;
    expect(mesh.count).toBe(1);
    const transform = new Matrix4();
    mesh.getMatrixAt(0, transform);
    const positions = mesh.geometry.getAttribute("position");
    let lowest = Infinity,
        outside = -Infinity;
    for (let i = 0; i < positions.count; i++) {
        const point = new Vector3().fromBufferAttribute(positions, i).applyMatrix4(transform);
        lowest = Math.min(lowest, point.y);
        outside = Math.max(outside, Math.hypot(point.x, point.z) - radiusAt(profiles.rocks, point.y));
    }
    expect(lowest).toBeGreaterThanOrEqual(floor);
    expect(lowest - floor).toBeLessThan(0.25);
    expect(outside).toBeLessThanOrEqual(0);
});

test("after straining 80 ml of ice remains below the shaker rim", () => {
    const ice = new Ice(profiles.shaker);
    const transform = new Matrix4();
    for (let i = 0; i < 160; i++) ice.update("cube", 80, i < 42 ? 12 : profiles.shaker[0]![0], 0.016, 16 * i, 0, false);
    const mesh = ice.group.children[0]! as InstancedMesh;
    expect(mesh.count).toBe(3);
    const centers = Array.from({ length: mesh.count }, (_, i) => {
        mesh.getMatrixAt(i, transform);
        return new Vector3().setFromMatrixPosition(transform);
    });
    expect(Math.min(...centers.map((p) => p.y))).toBeLessThan(3);
    expect(Math.max(...centers.map((p) => p.y))).toBeLessThan(11);
    for (const [i, p] of centers.entries()) for (const q of centers.slice(i + 1)) expect(p.distanceTo(q)).toBeGreaterThan(3.1);
});

test.each(["cube", "block", "crushed", "sphere"] as const)("%s ice breaks through the foam while its centre stays in the liquid", (kind) => {
    const ice = new Ice(profiles.rocks);
    const top = 5;
    for (let i = 0; i < 120; i++) ice.update(kind, kind === "crushed" ? 2 : iceAmount(kind), top, 0.016, 16 * i, 0, false);
    const mesh = ice.group.children[0]! as InstancedMesh;
    expect((mesh.material as ShaderMaterial).depthWrite).toBe(true);
    expect(mesh.count).toBe(1);
    const transform = new Matrix4();
    mesh.getMatrixAt(0, transform);
    const body = new Vector3().setFromMatrixPosition(transform);
    expect(body.y).toBeLessThan(top);
    const positions = mesh.geometry.getAttribute("position");
    let highest = 0;
    for (let i = 0; i < positions.count; i++) highest = Math.max(highest, body.fromBufferAttribute(positions, i).applyMatrix4(transform).y);
    expect(highest).toBeGreaterThan(top);
});

test("ice settles at rest, wakes when the liquid rises, and can be removed", () => {
    const ice = new Ice(profiles.rocks);
    expect(ice.update("cube", 46, 3, 0.016, 0, 0, true)).toBe(true);
    let settling = true;
    for (let i = 1; i < 130; i++) settling = ice.update("cube", 46, 3, 0.016, 16 * i, 0, false);
    expect(settling).toBe(false);
    expect(ice.update("cube", 46, 6, 0.016, 2300, 0, false)).toBe(true);
    expect(ice.update("cube", 0, 6, 0.016, 2400, 0, false)).toBe(false);
});

test("even a punch bowl shares one instance budget and preserves each ice type", () => {
    const mix = Object.freeze({ sphere: 78, cube: 810, block: 130, crushed: 1750 });
    const parts = iceLayout("crushed", 2768, mix);
    expect(parts).toHaveLength(4);
    expect(parts.map((x) => x.kind)).toEqual(["sphere", "block", "cube", "crushed"]);
    expect(parts.reduce((n, x) => n + x.count, 0)).toBe(maxPieces);
    expect(parts.every((x) => x.count > 0 && x.ml === mix[x.kind])).toBe(true);
});

test.each([
    ["highball", { block: 65, crushed: 45 }, 145],
    ["rocks", { sphere: 78, cube: 27 }, 91],
    ["shaker", { block: 260, crushed: 45 }, 140],
    ["glass-mug", { block: 260, crushed: 45 }, 135],
    ["double-rocks", { sphere: 78, block: 65, cube: 27, crushed: 45 }, 115],
] as const)("%s ice of different sizes comes to rest in one contact system", (name, mix, liquid) => {
    const profile = profiles[name];
    const ice = new Ice(profile);
    const { ice: kind, iceMl, iceMix } = iceView(Object.freeze(mix));
    const top = level(profile, (liquid + iceMl) / capacity(profile));
    let moving = true;
    for (let i = 0; i < 180; i++) moving = ice.update(kind!, iceMl, top, 0.016, 16 * i, i < 27 ? 0.15 : 0, i === 0, iceMix);
    expect(moving).toBe(false);
    expect(ice.group.children.map((mesh) => mesh.name).sort()).toEqual(Object.keys(mix).sort());
    const pieces: { p: Vector3; r: number }[] = [];
    for (const mesh of ice.group.children as InstancedMesh[]) {
        const m = new Matrix4();
        for (let i = 0; i < mesh.count; i++) {
            mesh.getMatrixAt(i, m);
            const p = new Vector3().setFromMatrixPosition(m);
            const r = new Vector3().setFromMatrixScale(m).x;
            expect(p.y).toBeGreaterThan(profile[0]![0]);
            expect(p.y).toBeLessThan(profile.at(-1)![0]);
            expect(Math.hypot(p.x, p.z) + r).toBeLessThanOrEqual(radiusAt(profile, p.y) + 1e-5);
            pieces.push({ p, r });
        }
    }
    const separations = pieces.flatMap((a, i) => pieces.slice(i + 1).map((b) => a.p.distanceTo(b.p) / (a.r + b.r)));
    expect(Math.min(...separations)).toBeGreaterThan(0.88);
});

test("adding a cap of crushed ice to a settled block leaves the chips above the block", () => {
    const ice = new Ice(profiles.highball);
    for (let i = 0; i < 160; i++) ice.update("block", 65, 8, 0.016, i * 16, 0, i === 0);
    const block = ice.group.children[0] as InstancedMesh;
    for (let i = 0; i < 160; i++) ice.update("block", 110, 10, 0.016, (160 + i) * 16, 0, i === 0, { block: 65, crushed: 45 });
    expect(ice.group.children[0]).toBe(block);
    const chips = ice.group.children[1] as InstancedMesh;
    const m = new Matrix4();
    block.getMatrixAt(0, m);
    const blockCenter = m.elements[13];
    const heights = Array.from({ length: chips.count }, (_, i) => {
        chips.getMatrixAt(i, m);
        return m.elements[13];
    });
    expect(Math.min(...heights)).toBeGreaterThan(blockCenter);
    expect(Math.max(...heights)).toBeLessThan(profiles.highball.at(-1)![0]);
});

test("adding and removing an ice type preserves its neighbours and disposes all retired GPU batches", () => {
    const ice = new Ice(profiles.highball);
    ice.update("block", 65, 8, 0.016, 0, 0, false);
    const original = ice.group.children[0];
    let freed = 0;
    for (let i = 1; i <= 8; i++) {
        ice.update("block", 110, 8, 0.016, i * 32, 0, false, { block: 65, crushed: 45 });
        const mesh = ice.group.children[1] as InstancedMesh;
        expect(mesh.name).toBe("crushed");
        const record = () => freed++;
        mesh.addEventListener("dispose", record);
        mesh.geometry.addEventListener("dispose", record);
        (mesh.material as ShaderMaterial).addEventListener("dispose", record);
        ice.update("block", 65, 8, 0.016, i * 32 + 16, 0, false);
        expect(ice.group.children).toEqual([original]);
    }
    expect(freed).toBe(24);
    ice.update("block", 0, 8, 0.016, 420, 0, false);
    expect(ice.group.children).toHaveLength(0);
});
