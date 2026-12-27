import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Profile } from "@/simulation/rendering/profiles";

export type Point = [number, number, number];
export const tau = Math.PI * 2;
export const halfPi = Math.PI * 0.5;

export function part(parent: T.Object3D, material: T.Material, geometry: T.BufferGeometry, x = 0, y = 0, z = 0) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = material instanceof T.MeshStandardMaterial && !material.transparent && !(geometry instanceof T.PlaneGeometry);
    if (material.userData.crystal) mesh.layers.set(1);
    parent.add(mesh);
    return mesh;
}

export function lathe(parent: T.Object3D, material: T.Material, profile: Profile, segments = 64) {
    return part(
        parent,
        material,
        new T.LatheGeometry(
            profile.map(([y, r]) => new T.Vector2(r, y)),
            segments,
        ),
    );
}

export function sphere(parent: T.Object3D, material: T.Material, r: number, x: number, y: number, z: number, segments = 20) {
    return part(parent, material, new T.SphereGeometry(r, segments, Math.max(6, segments / 2)), x, y, z);
}

export function block(parent: T.Object3D, material: T.Material, size: Point, center: Point, bevel = 0.09) {
    return part(parent, material, new RoundedBoxGeometry(...size, 2, bevel), ...center);
}

export function ring(parent: T.Object3D, material: T.Material, y: number, radius: number, thickness: number, segments = 64) {
    const mesh = part(parent, material, new T.TorusGeometry(radius, thickness, 8, segments), 0, y);
    mesh.rotation.x = halfPi;
    return mesh;
}

export function tube(parent: T.Object3D, material: T.Material, r: number, points: Point[], segments = 32, sides = 8) {
    return part(parent, material, new T.TubeGeometry(new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v))), segments, r, sides));
}

export function rod(parent: T.Object3D, material: T.Material, r: number, start: Point, end: Point, rTop = r, segments = 16) {
    const a = new T.Vector3(...start),
        b = new T.Vector3(...end);
    const mesh = part(parent, material, new T.CylinderGeometry(rTop, r, b.distanceTo(a), segments));
    mesh.position.lerpVectors(a, b, 0.5);
    mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.sub(a).normalize());
    return mesh;
}

export function texture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext("2d")!);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return map;
}

export function enamel(color: T.ColorRepresentation, roughness = 0.4, metalness = 0.02) {
    return new T.MeshStandardMaterial({ color, roughness, metalness });
}

// A garnish can have dozens of tiny pieces. Bake rigid parts using a common
// material together once, retaining separate transforms only for moving groups.
export function batch(group: T.Group) {
    const bins = new Map<T.Material, T.Mesh<T.BufferGeometry, T.Material>[]>();
    for (const child of group.children) {
        if (!(child instanceof T.Mesh)) continue;
        if (!bins.has(child.material)) bins.set(child.material, []);
        bins.get(child.material)!.push(child);
    }
    for (const [material, meshes] of bins) {
        if (meshes.length < 2) continue;
        const mixed = meshes.some((m) => !m.geometry.index);
        const parts = meshes.map((m) => {
            group.remove(m);
            m.updateMatrix();
            const geo = mixed && m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
            geo.applyMatrix4(m.matrix);
            return geo;
        });
        part(group, material, mergeGeometries(parts));
        for (const geo of parts) geo.dispose();
    }
    return group;
}

export function release(group: T.Object3D, shared?: Set<T.Material>) {
    const materials = new Set<T.Material>();
    group.removeFromParent();
    group.traverse((child) => {
        if (child instanceof T.Mesh) {
            child.geometry.dispose();
            if (child instanceof T.InstancedMesh) child.dispose();
            if (!shared?.has(child.material)) materials.add(child.material);
        }
    });
    for (const m of materials) {
        if ("map" in m && m.map instanceof T.Texture) m.map.dispose();
        m.dispose();
    }
    group.clear();
}
