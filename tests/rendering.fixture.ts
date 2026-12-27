import { createApp, h, reactive, shallowRef } from "vue";
import { createI18n } from "vue-i18n";
import { loadLanguage } from "@/locales/content";
import zh from "@/locales/messages/zh-CN.json";
import en from "@/locales/messages/en-US.json";
import BarScene from "@/simulation/rendering/BarScene.vue";
import ModelViewer from "@/simulation/rendering/ModelViewer.vue";
import type { Cue, SceneProps, SceneItem, VesselId, ViewerProps } from "@/simulation/rendering/types";

const vessel = (capacity: number) => ({ ml: 0, capacity, color: "#ecae56" });
const state = reactive<SceneProps>({
    vessels: { glass: vessel(330), shaker: vessel(750), mixing: vessel(600), jigger: vessel(60), blender: vessel(1200) },
    bottle: { name: "金酒", color: "#deedf0", kind: "spirit", opacity: 0.1 },
    glass: "highball",
    target: "jigger",
    volume: 0.18,
});
const events: string[] = [];
let counter = 0;

// Observe GL and audio in this page only. Pair explicit create/delete calls
// separately from checking object validity after a context has been lost.
const frames: number[] = [];
const gl = WebGL2RenderingContext.prototype;
const contexts = new Set<WebGL2RenderingContext>();
const buffers = new Map<WebGLBuffer, WebGL2RenderingContext>();
const textures = new Map<WebGLTexture, WebGL2RenderingContext>();
const programs = new Map<WebGLProgram, WebGL2RenderingContext>();
const origins = new WeakMap<object, string>();
const traceGL = new URLSearchParams(location.search).has("traceGL");
if (traceGL) {
    // The short diagnostic run also names internal shader and texture
    // allocations for which the renderer relies on context destruction.
    gl.linkProgram = new Proxy(gl.linkProgram, {
        apply(link, context: WebGL2RenderingContext, args: [WebGLProgram]) {
            const [program] = args;
            const shader = context.getAttachedShaders(program)?.[0];
            const source = shader && context.getShaderSource(shader);
            if (source) origins.set(program, source.match(/#define SHADER_NAME (\S+)/)?.[1] ?? source.match(/#define SHADER_TYPE (\S+)/)?.[1] ?? "unnamed shader");
            return Reflect.apply(link, context, args);
        },
    });
}
const createBuffer = gl.createBuffer,
    deleteBuffer = gl.deleteBuffer;
const createTexture = gl.createTexture,
    deleteTexture = gl.deleteTexture;
const createProgram = gl.createProgram,
    deleteProgram = gl.deleteProgram;
gl.createBuffer = function () {
    const b = createBuffer.call(this);
    buffers.set(b, this);
    return b;
};
gl.deleteBuffer = function (b) {
    if (b) buffers.delete(b);
    deleteBuffer.call(this, b);
};
gl.createTexture = function () {
    contexts.add(this);
    const t = createTexture.call(this);
    textures.set(t, this);
    if (traceGL) {
        const calls = new Error().stack
            ?.split("\n")
            .slice(2, 10)
            .map((s) => s.trim().split(" ")[1])
            .filter((s) => s && !s.includes("/"));
        if (calls) origins.set(t, calls.join(" → "));
    }
    return t;
};
gl.deleteTexture = function (t) {
    if (t) textures.delete(t);
    deleteTexture.call(this, t);
};
gl.createProgram = function () {
    const p = createProgram.call(this);
    programs.set(p, this);
    return p;
};
gl.deleteProgram = function (p) {
    if (p) programs.delete(p);
    deleteProgram.call(this, p);
};
const copy = gl.copyTexSubImage2D;
gl.copyTexSubImage2D = function (...args) {
    frames.push(performance.now());
    return copy.apply(this, args);
};
let meter: AnalyserNode | undefined;
AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
    apply(connect, node: AudioNode, args) {
        if (args[0] instanceof AudioDestinationNode) {
            meter = node.context.createAnalyser();
            meter.fftSize = 2048;
            node.connect(meter);
        }
        return Reflect.apply(connect, node, args);
    },
});
const i18n = createI18n({
    legacy: false,
    locale: "zh-CN",
    fallbackLocale: "en-US",
    messages: {
        "zh-CN": { scene: zh.scene, modelViewer: zh.modelViewer },
        "en-US": { scene: en.scene, modelViewer: en.modelViewer },
    },
});
const scene = shallowRef<InstanceType<typeof BarScene>>();
const fixture = {
    displayed() {
        return scene.value?.displayed;
    },
    async snapshot() {
        return scene.value?.snapshot() ?? null;
    },
    async language(lang: "zh-CN" | "en-US") {
        await loadLanguage(lang);
        i18n.global.locale.value = lang;
    },
    state,
    events,
    frames,
    resources() {
        return { buffers: buffers.size, textures: textures.size, programs: programs.size };
    },
    retirement() {
        const names = [...textures.keys(), ...programs.keys()].map((handle) => origins.get(handle)).filter(Boolean);
        return {
            unmatched: fixture.resources(),
            trace: [...new Set(names)],
            contexts: contexts.size,
            lost: [...contexts].filter((gl) => gl.isContextLost()).length,
            valid: {
                buffers: [...buffers].filter(([b, gl]) => gl.isBuffer(b)).length,
                textures: [...textures].filter(([t, gl]) => gl.isTexture(t)).length,
                programs: [...programs].filter(([p, gl]) => gl.isProgram(p)).length,
            },
        };
    },
    peak() {
        if (!meter) return 0;
        const data = new Float32Array(meter.fftSize);
        meter.getFloatTimeDomainData(data);
        return Math.max(...data.map(Math.abs));
    },
    display: reactive<{ model?: ViewerProps["model"]; mounted: boolean }>({ mounted: true }),
    act(cue: Omit<Cue, "id">) {
        state.cue = { ...cue, id: ++counter };
        return counter;
    },
};
declare global {
    interface Window {
        benchTest: typeof fixture;
    }
}

window.benchTest = fixture;
function onPour(to: VesselId | null) {
    events.push("pour:" + to);
    if (!to) state.cue = undefined;
    else if (to !== state.cue?.to) fixture.act({ action: "measure", from: "bottle", to, live: true });
}
function onDone(id: number) {
    events.push("done:" + id);
    if (state.cue?.id === id) state.cue = undefined;
}

const app = createApp({
    render() {
        if (!fixture.display.mounted) return null;
        if (fixture.display.model) return h(ModelViewer, { model: fixture.display.model, mode: state.mode });
        return h(BarScene, {
            ...state,
            ref: scene,
            onPour,
            onDone,
            onPick: (item: SceneItem) => events.push("pick:" + item),
            onDrop: (from: SceneItem, to: VesselId) => events.push("drop:" + from + ":" + to),
        });
    },
});
app.use(i18n);
app.mount("#root");
