import * as T from "three";
import { Studio } from "@/simulation/rendering/studio";
import { exhibit, strainers } from "@/simulation/rendering/tools";
import type { CounterMaps } from "./counterMaps";
import { counter } from "@/simulation/rendering/counter";
import { enamel, lathe, ring } from "@/simulation/rendering/geometry";
import type { ViewerProps, ToolId } from "@/simulation/rendering/types";

export class Viewer {
    private readonly studio: Studio;
    private readonly pivot = new T.Group();
    private readonly plinth = new T.Group();
    private readonly shade: T.Mesh;
    private center = 0;
    private radius = 0;
    private elevation = 0.25;
    private zoom = 1;
    private frame = 0;

    constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, maps: CounterMaps, id: ViewerProps["model"]) {
        const s = (this.studio = new Studio(canvas, gl));
        counter(s, maps);
        s.scene.add(this.pivot, this.plinth);
        this.shade = s.contact(1);
        lathe(
            this.plinth,
            enamel("#161d1e", 0.41, 0.137),
            [
                [-0.72, 0],
                [-0.72, 0.96],
                [-0.65, 1],
                [-0.19, 1],
                [-0.135, 0.99],
                [-0.112, 0],
            ],
            80,
        );
        ring(this.plinth, s.brass, -0.37, 1, 0.006);
        this.show(id);
    }

    show(id: ViewerProps["model"]) {
        const s = this.studio;
        if (this.pivot.children.length) s.release(this.pivot.children[0]!);
        const model = exhibit(id, s);
        const filter = strainers.has(id as ToolId);
        if (filter) model.rotation.x = 0.91;
        if (id === "spoon" || id === "scoop" || id === "ice-pick" || id === "pick") model.rotation.z = -0.24;
        if (id === "channel-knife" || id === "peeler") model.rotation.y = -0.4;
        const bounds = new T.Box3().setFromObject(model);
        const size = bounds.getSize(new T.Vector3());
        model.position.sub(bounds.getCenter(new T.Vector3()));
        this.center = size.y / 2 + 0.76;
        this.radius = Math.max(size.y, Math.hypot(size.x, size.z)) * 0.5;
        this.pivot.position.y = this.center;
        this.pivot.rotation.y = filter ? -0.27 : id === "bar-knife" || id === "ice-knife" ? -0.64 : -0.32;
        this.pivot.add(model);
        this.zoom = 1;
        this.elevation = id === "smoker" ? 0.64 : filter ? 0.21 : id === "press" ? 0.34 : 0.344;
        const base = Math.max(3.2, this.radius * 0.83, size.x * 0.72);
        this.plinth.position.y = 0.85;
        this.plinth.scale.set(base, 1, base);
        this.shade.position.y = 0.752;
        const shade = Math.max(1.68, Math.min(size.x, size.z) * 0.52);
        this.shade.scale.set(shade, shade, 1);
        this.invalidate();
    }

    rotate(dx: number, dy: number) {
        this.pivot.rotation.y += dx * 0.011;
        this.elevation = T.MathUtils.clamp(this.elevation + dy * 0.008, 0.035, 1.47);
        this.invalidate();
    }

    magnify(delta: number) {
        this.zoom = T.MathUtils.clamp(this.zoom + delta, 0.85, 2.3);
        this.invalidate();
    }

    resize(w: number, h: number) {
        this.studio.resize(w, h);
        this.invalidate();
    }

    private invalidate() {
        if (this.frame || !this.studio.width) return;
        this.frame = requestAnimationFrame(() => {
            this.frame = 0;
            const s = this.studio;
            const distance = (this.radius * 5.12) / (Math.min(1, s.camera.aspect) * this.zoom);
            s.camera.position.set(0, this.center + Math.sin(this.elevation) * distance, Math.cos(this.elevation) * distance);
            s.camera.lookAt(0, this.center, 0);
            s.render();
        });
    }

    dispose() {
        cancelAnimationFrame(this.frame);
        this.studio.dispose();
    }
}
