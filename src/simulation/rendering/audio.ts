import type { Cue } from "@/simulation/rendering/types";
import { clamp, pouring, pourLeadMs, cueTimeScale } from "@/simulation/rendering/motion";

// Procedural, non-musical foley. No network, sample pack, recording or
// persistent sound loop. The volume is always a user-controlled master gain.
export class Foley {
    private context?: AudioContext;
    private output?: GainNode;
    private scene?: GainNode;
    private noise?: AudioBuffer;
    private volume = 0;
    private cycle?: number;

    level(amount: number) {
        this.volume = clamp(amount);
        if (!this.volume) this.stop();
        if (this.context && this.output) this.output.gain.setTargetAtTime(this.volume * 0.46, this.context.currentTime, 0.016);
    }

    private initialize() {
        const ctx = (this.context = new AudioContext());
        const bus = (this.output = ctx.createGain());
        bus.gain.value = this.volume * 0.46;
        bus.connect(ctx.destination);
        const sample = (this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate));
        const data = sample.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
    }

    private sound(at: number, seconds: number, strength: number, hz: number, end: number, filterQ?: number, continuous = false) {
        const ctx = this.context!;
        const node = ctx.createGain();
        node.gain.setValueAtTime(0.00001, at);
        node.gain.exponentialRampToValueAtTime(strength, at + Math.min(seconds * 0.18, 0.023));
        if (!continuous) node.gain.exponentialRampToValueAtTime(0.00001, at + seconds);
        node.connect(this.scene!);
        const source = filterQ ? ctx.createBufferSource() : ctx.createOscillator();
        let pitch: AudioParam;
        if (source instanceof AudioBufferSourceNode) {
            const filter = ctx.createBiquadFilter();
            filter.type = "bandpass";
            filter.Q.value = filterQ!;
            pitch = filter.frequency;
            source.buffer = this.noise!;
            source.loop = continuous;
            source.connect(filter).connect(node);
        } else {
            pitch = source.frequency;
            source.connect(node);
        }
        pitch.setValueAtTime(hz, at);
        pitch.exponentialRampToValueAtTime(end, at + seconds);
        source.start(at);
        if (!continuous) source.stop(at + seconds + 0.02);
        else this.loop.push(source);
    }

    private loop: AudioScheduledSourceNode[] = [];

    private clink(at: number, factor: number, loudness: number) {
        this.sound(at, 0.042, 0.23 * loudness, 3300, 1600, 1.8);
        for (const [hz, amp, decay] of [
            [1923, 0.102, 0.195],
            [3137, 0.062, 0.139],
            [4571, 0.031, 0.112],
        ] as [number, number, number][]) {
            this.sound(at, decay, loudness * amp, hz * factor, hz * factor * 0.994);
        }
    }

    stop() {
        window.clearInterval(this.cycle);
        if (!this.context || !this.scene) return;
        const now = this.context.currentTime;
        this.scene.gain.setTargetAtTime(0.00001, now, 0.019);
        for (const n of this.loop) n.stop(now + 0.087);
        this.loop = [];
        this.scene = undefined;
    }

    play(cue: Cue, carbonated: boolean, reduced: boolean) {
        this.stop();
        if (!this.volume || typeof AudioContext === "undefined") return;
        if (!this.context) this.initialize();
        const ctx = this.context!;
        if (ctx.state === "suspended") void ctx.resume();
        this.scene = ctx.createGain();
        this.scene.connect(this.output!);
        const start = ctx.currentTime + 0.015;
        const slow = cueTimeScale(cue, reduced);
        if (pouring.has(cue.action)) {
            const at = start + (cue.live ? pourLeadMs(reduced) / 1000 : 0.31 * slow);
            this.sound(at, 0.94 * slow, 0.45, 460, 1020, 0.76, !!cue.live);
            this.sound(at, 1.04 * slow, 0.32, 2020, 2640, 1.94, !!cue.live);
            if (carbonated) this.sound(at, 1.54, 0.35, 6030, 10112, 0.9, !!cue.live);
            for (let i = 0; i < 21; i++) {
                const hz = 225 + Math.random() * 870;
                this.sound(at + i * 0.033 * slow, 0.049, 0.073, hz, hz * 1.55);
            }
        } else if (cue.action === "ice") {
            for (let i = 0; i < 5; i++) this.clink(start + (0.25 + i * 0.063) * slow, 0.72 + Math.random() * 0.61, 1 - i * 0.137);
        } else if (["shake", "dryShake", "stir", "muddle", "blend"].includes(cue.action)) {
            const rhythm = cue.action === "stir" ? 1.092 : cue.action === "muddle" ? 1.036 : 1.43;
            this.mix(cue, start, slow);
            if (cue.live) this.cycle = window.setInterval(() => this.mix(cue, ctx.currentTime, 1), rhythm * 1000);
        } else if (cue.action === "express" || cue.action === "rim" || cue.action === "chill") {
            this.sound(start + 0.23, 0.56, 0.193, 2712, 4867, 0.91);
        } else {
            this.sound(start, 0.137, 0.36, 428, 170, 0.89);
            this.clink(start + 0.037, 0.74, 0.5);
        }
    }

    private mix(cue: Cue, start: number, slow: number) {
        if (cue.action === "shake" || cue.action === "dryShake") {
            for (let i = 0; i < 10; i++) {
                const at = start + (0.21 + i * 0.143) * slow;
                this.sound(at, 0.14, 0.57, i % 2 ? 376 : 790, 2299, 1.1);
                if (cue.action === "shake") this.clink(at + 0.02, 0.64 + Math.random() * 0.33, 0.46);
            }
        } else if (cue.action === "stir") {
            for (let i = 0; i < 6; i++) {
                const at = start + (0.31 + i * 0.182) * slow;
                this.sound(at, 0.212, 0.198, 611, 1521, 0.72);
                this.clink(at, 0.95 + Math.random() * 0.2, 0.36);
            }
        } else if (cue.action === "muddle") {
            for (let i = 0; i < 4; i++) this.sound(start + (0.32 + i * 0.259) * slow, 0.17, 0.46, 348, 144, 0.7);
        } else if (cue.action === "blend") {
            this.sound(start + 0.23, 1.4, 0.58, 541, 1631, 1.52);
            this.sound(start + 0.26, 1.43, 0.082, 92, 193);
        }
    }

    dispose() {
        this.stop();
        if (this.context) void this.context.close();
    }
}
