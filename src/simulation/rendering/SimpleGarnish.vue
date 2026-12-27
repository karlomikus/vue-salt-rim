<script setup lang="ts">
import type { GarnishId } from "@/simulation/rendering/types";
defineProps<{ id: GarnishId }>();
const palette: Record<GarnishId, string> = {
    lemon: "#fbd659",
    lime: "#a8be52",
    orange: "#fb9841",
    twist: "#fdaa52",
    mint: "#548938",
    cherry: "#ce243c",
    olive: "#878c48",
    powder: "#7d3e13",
    bitters: "#ae451c",
    grapefruit: "#ef7565",
    apple: "#fff3be",
    cucumber: "#c3dc8c",
    rosemary: "#87b46c",
    basil: "#409654",
    pineapple: "#efbe37",
    cinnamon: "#9e5324",
};
</script>
<template>
    <g :fill="palette[id]" :data-garnish="id">
        <path v-if="id === 'mint'" d="M0,0Q-4,0 -3,-2Q-1,-2 0,0Q-2,-2 0,-3Q2,-2 0,0Q1,-2 3,-2Q4,0 0,0Z" />
        <path v-else-if="id === 'basil'" d="M0,0Q-4,-1 -2.3,-3.8Q0,-3 0,0Q0,-3 2.6,-3Q3,-.5 0,0Z" />
        <g v-else-if="id === 'rosemary'" :stroke="palette[id]" stroke-width=".26" stroke-linecap="round">
            <path d="M0,1V-4.2" />
            <path v-for="j in 7" :key="j" d="M-.7,-1L0,0L.7,-.92" :transform="'translate(0 ' + -j * 0.56 + ')'" fill="none" />
        </g>
        <path v-else-if="id === 'twist'" d="M1,-2Q-3,-1 0,0T-1,2" :stroke="palette[id]" stroke-width=".65" fill="none" />
        <g v-else-if="id === 'cherry' || id === 'olive'">
            <path d="M-3,0H3" stroke="#c5924e" />
            <circle r="1.02" />
            <path v-if="id === 'cherry'" d="M0,-.91 Q0,-2 1.3,-2.7" stroke="#ab814e" fill="none" />
            <circle v-else cx=".59" cy="-.13" r=".22" fill="#bf3621" stroke="none" />
        </g>
        <g v-else-if="id === 'powder' || id === 'bitters'" stroke="none">
            <circle
                v-for="j in id === 'powder' ? 65 : 3"
                :key="j"
                :cx="id === 'powder' ? Math.sin(j * 92) * 1.84 : j - 2"
                :cy="id === 'powder' ? Math.sin(j * 68) * 0.27 : Math.cos(j * 3) * 0.11"
                :r="id === 'powder' ? 0.067 : 0.225"
            />
        </g>
        <path v-else-if="id === 'pineapple'" d="M0,1.5L-2,-2Q0,-3.2 2,-2Z" stroke="#8a6c29" />
        <g v-else-if="id === 'apple'" stroke="#bd3631">
            <path v-for="j in 3" :key="j" d="M0,1.4Q-1.8,-.2 -1.45,-2.1 Q0,-2.92 1.45,-2.1 Q1.8,-.2 0,1.4Z" :transform="'rotate(' + (j - 2) * 17 + ' 0 1.4)'" />
        </g>
        <g v-else-if="id === 'cinnamon'" stroke="#ce9256" transform="rotate(16)">
            <rect x="-.42" y="-3.24" width=".84" height="5.7" rx=".13" />
            <path d="M-.1,-3V2.4" />
        </g>
        <g v-else-if="id === 'cucumber'">
            <circle r="1.9" stroke="#34713b" stroke-width=".23" />
            <ellipse v-for="j in 3" :key="j" cy="-.62" rx=".3" ry=".53" :transform="'rotate(' + j * 120 + ')'" fill="#f3f2c8" stroke="none" />
        </g>
        <g v-else>
            <circle r="2.12" :stroke="id === 'grapefruit' ? '#efa235' : '#f4eec2'" />
            <path d="M0,-2V2M-2,0H2M-1.4,-1.4L1.4,1.4M-1.4,1.4L1.4,-1.4" />
        </g>
    </g>
</template>
