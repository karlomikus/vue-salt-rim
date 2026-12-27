import { level, radiusAt, type Profile } from "@/simulation/rendering/profiles";

// Cross-sections are circles. Under tilt the gravity plane cuts circular segments
// from them. Integrating these areas approximates displaced volume without SPH.
export function tiltedLevel(p: Profile, normal: { x: number; y: number; z: number }, fraction: number): number {
    const side = Math.hypot(normal.x, normal.z);
    if (side < 0.12) {
        const y = level(p, normal.y > 0 ? fraction : 1 - fraction);
        const span = side * radiusAt(p, y);
        if (side < 0.001 || (y - span > p[0]![0] && y + span < p.at(-1)![0])) return normal.y * y;
    }
    let min = Infinity,
        max = -Infinity;
    for (const [y, r] of p) {
        min = Math.min(min, y * normal.y - r * side);
        max = Math.max(max, y * normal.y + r * side);
    }
    if (fraction <= 0) return min;
    if (fraction >= 1) return max;
    // Midpoint quadrature with extra samples for long straight walls.
    const slices = Math.max(40, Math.ceil(2 * p.at(-1)![0]));
    const samples = new Float64Array(slices);
    const y0 = p[0]![0],
        dy = (p.at(-1)![0] - y0) / slices;
    let total = 0;
    for (let i = 0; i < slices; i++) {
        const r = (samples[i] = radiusAt(p, y0 + (i + 0.5) * dy));
        total += Math.PI * r * r;
    }
    for (let k = 0; k < 15; k++) {
        const test = (min + max) * 0.5;
        let sum = 0;
        for (let i = 0; i < slices; i++) {
            const radius = samples[i]!;
            const d = (test - normal.y * (y0 + (i + 0.5) * dy)) / (side * radius);
            if (d <= -1) continue;
            sum += radius * radius * (d >= 1 ? Math.PI : Math.acos(-d) + d * Math.sqrt(1 - d * d));
        }
        if (sum > total * fraction) max = test;
        else min = test;
    }
    return (min + max) * 0.5;
}
