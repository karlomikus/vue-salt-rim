import * as T from "three";
import { radiusAt, type Profile } from "@/simulation/rendering/profiles";

// A strip of chords spanning the intersection of each frustum with a plane.
// The liquid remains inside the same wall at steep tilts or in a bulbous bowl.
const steps = 26;
export function capGeometry(p: Profile) {
    const geo = new T.BufferGeometry();
    const count = (p.length - 1) * (steps + 1) * 2;
    const positions = new T.BufferAttribute(new Float32Array(count * 3), 3);
    positions.setUsage(T.DynamicDrawUsage);
    const indices = [];
    for (let i = 0; i < count - 2; i += 2) {
        if ((i / 2 + 1) % (steps + 1) === 0) continue;
        indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
    }
    geo.setAttribute("position", positions);
    geo.setIndex(indices);
    return geo;
}

export function cutSurface(p: Profile, normal: T.Vector3, plane: number, geo: T.BufferGeometry) {
    const side = Math.hypot(normal.x, normal.z);
    const pos = geo.getAttribute("position");
    let vertex = 0;
    if (side < 0.001) {
        const y = plane / normal.y;
        const r = radiusAt(p, y);
        for (let j = 0; j <= steps; j++) {
            const t = (Math.PI * j) / steps;
            const x = r * Math.cos(t),
                z = r * Math.sin(t);
            pos.setXYZ(vertex++, x, y, z);
            pos.setXYZ(vertex++, x, y, -z);
        }
    } else {
        const nx = normal.x / side,
            nz = normal.z / side;
        for (let i = 1; i < p.length; i++) {
            const [a, r] = p[i - 1]!,
                [b, s] = p[i]!;
            const u = (plane - normal.y * a) / side,
                v = (plane - normal.y * b) / side;
            let low = 0,
                high = 1;
            for (const sign of [-1, 1]) {
                const left = r + sign * u,
                    right = s + sign * v;
                if (left < 0 && right < 0) {
                    low = 1;
                    high = 0;
                    break;
                }
                if (left < 0) low = Math.max(low, left / (left - right));
                if (right < 0) high = Math.min(high, left / (left - right));
            }
            if (high <= low) continue;
            for (let j = 0; j <= steps; j++) {
                const t = low + (high - low) * (0.5 - 0.5 * Math.cos((Math.PI * j) / steps));
                const x = u + (v - u) * t,
                    y = a + (b - a) * t;
                const radial = r + (s - r) * t;
                const z = Math.sqrt(Math.max(0, radial * radial - x * x));
                pos.setXYZ(vertex++, x * nx - z * nz, y, x * nz + z * nx);
                pos.setXYZ(vertex++, x * nx + z * nz, y, x * nz - z * nx);
            }
        }
    }
    pos.needsUpdate = true;
    geo.setDrawRange(0, (vertex / (2 * (steps + 1))) * steps * 6);
}
