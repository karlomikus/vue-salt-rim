<script setup lang="ts">
import { computed } from "vue";
import { looseIce } from "@/simulation/rendering/motion";
import { iceLayout, iceRadius, level, type Profile } from "@/simulation/rendering/profiles";
import type { IceKind, VesselView } from "@/simulation/rendering/types";

const props = defineProps<{ vessel: VesselView; profile: Profile; aerial?: boolean }>();

// In a cutaway, draw whole pieces below the chips. In the plan view keep
// every symbol inside the square inscribed in the rim, including mixed ice.
const pieces = computed(() => {
    const { vessel: v, profile, aerial } = props;
    const [height, rim] = profile.at(-1)!;
    const width = rim * (aerial ? Math.SQRT2 : 1.78);
    const depth = aerial ? width : height - profile[0]![0];
    const loose = looseIce(v);
    if (!loose.iceMl) return [];
    const groups = iceLayout(loose.ice ?? "cube", loose.iceMl, loose.iceMix);
    const sizes = groups.flatMap(({ kind, count, ml }) => {
        const size = iceRadius(kind, ml / count) * (kind === "sphere" ? 2 : kind === "crushed" ? 0.93 : 1.59);
        return Array.from({ length: count }, () => ({ kind, size }));
    });
    // Pack into rows, trying a smaller scale only when the stack would
    // breach the rim. Leave room for a chip's cut corners and uneven tilt.
    const result: { kind: IceKind; x: number; y: number; size: number }[] = [];
    let scale = Math.min(1, width / (sizes[0]!.size + 0.12));
    let stack = 0;
    do {
        stack = 0;
        result.length = 0;
        for (let start = 0; start < sizes.length;) {
            let end = start;
            let used = 0;
            let rowHeight = 0;
            const chips = sizes[start]!.kind === "crushed";
            while (end < sizes.length) {
                const p = sizes[end]!;
                const pitch = (p.size + 0.12) * scale;
                if (end > start && (used + pitch > width || (p.kind === "crushed") !== chips)) break;
                used += pitch;
                rowHeight = Math.max(rowHeight, pitch);
                end++;
            }
            let x = -used / 2;
            for (let i = start; i < end; i++) {
                const { kind, size } = sizes[i]!;
                const pitch = (size + 0.12) * scale;
                const jitter = chips ? pitch * 0.035 : 0;
                result.push({
                    kind,
                    x: x + pitch / 2 + jitter * Math.sin(i * 7),
                    y: -stack - pitch / 2 + jitter * Math.cos(i * 9),
                    size: size * scale * (chips ? 0.85 + 0.05 * Math.sin(i * 11) : 1),
                });
                x += pitch;
            }
            stack += rowHeight;
            start = end;
        }
        scale *= 0.91;
    } while (stack > depth);
    const surface = level(profile, (v.ml + v.iceMl!) / v.capacity);
    const y = aerial ? stack / 2 : -Math.max(profile[0]![0], surface - stack);
    return result.map((p, i) => ({ ...p, y: p.y + y, angle: p.kind === "crushed" ? 13 * Math.sin(i * 2.4) : 0 }));
});
</script>

<template>
    <g fill="#ceeff7" fill-opacity=".66" stroke="#ffffff" stroke-opacity=".84">
        <g
            v-for="(p, i) in pieces"
            :key="i"
            :class="'ice-' + p.kind"
            :transform="'translate(' + p.x + ' ' + p.y + ') rotate(' + p.angle + ')'"
            :stroke-width="Math.min(0.14, p.size * 0.09)"
        >
            <circle v-if="p.kind === 'sphere'" :r="p.size / 2" />
            <rect v-else :x="-p.size / 2" :y="-p.size / 2" :width="p.size" :height="p.size" :rx="p.size * (p.kind === 'block' ? 0.05 : 0.16)" />
            <path v-if="p.kind === 'sphere'" d="M-.38 0 Q-.34 -.34 0 -.38" stroke-width=".048" fill="none" :transform="'scale(' + p.size + ')'" />
            <path v-else-if="p.kind === 'block'" d="M-.39 .12 V-.39 H.16" stroke-width=".038" fill="none" :transform="'scale(' + p.size + ')'" />
        </g>
    </g>
</template>
