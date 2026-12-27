import * as T from "three";
import { part, tau } from "@/simulation/rendering/geometry";

const rings = 22;
const segments = 8;

export class Stream {
    readonly group = new T.Group();
    private readonly pipe = new T.BufferGeometry();
    private readonly drops: T.InstancedMesh;
    private readonly material = new T.MeshStandardMaterial({ roughness: 0.143, transparent: true, opacity: 0.83, depthWrite: false });
    private readonly droplet = new T.Object3D();
    private readonly position = new T.BufferAttribute(new Float32Array((rings + 1) * segments * 3), 3);
    constructor() {
        const faces = [];
        for (let i = 0; i < rings; i++)
            for (let j = 0; j < segments; j++) {
                const a = i * segments + j,
                    b = i * segments + ((j + 1) % segments);
                faces.push(a, b, a + segments, b, b + segments, a + segments);
            }
        this.position.setUsage(T.DynamicDrawUsage);
        this.pipe.setAttribute("position", this.position);
        this.pipe.setIndex(faces);
        const pipe = part(this.group, this.material, this.pipe);
        pipe.frustumCulled = false;
        pipe.renderOrder = 32;
        this.drops = new T.InstancedMesh(new T.SphereGeometry(1, 8, 6), this.material, 23);
        this.drops.renderOrder = 32;
        this.drops.frustumCulled = false;
        this.group.add(this.drops);
    }

    draw(from: T.Vector3, to: T.Vector3, color: string, time: number, amount: number, grains = false) {
        this.group.visible = amount > 0.018;
        if (!this.group.visible) return;
        this.material.color.set(color);
        this.material.emissive.copy(this.material.color).multiplyScalar(0.138);
        this.material.opacity = grains ? 1 : 0.79;
        this.group.children[0]!.visible = !grains;
        const width = Math.min(Math.sqrt(amount), 1.11) * 0.183;
        for (let i = 0; i <= rings; i++) {
            const t = i / rings,
                f = t * 0.41 + t * t * 0.59;
            const centerX = from.x + (to.x - from.x) * t;
            const centerY = from.y + (to.y - from.y) * f;
            const centerZ = from.z + (to.z - from.z) * t;
            const radius = width * (1 - 0.37 * t + 0.077 * Math.sin(31 * t - time * 0.033));
            for (let j = 0; j < segments; j++) {
                const phi = (j * tau) / segments;
                this.position.setXYZ(i * segments + j, centerX + radius * Math.cos(phi), centerY, centerZ + radius * Math.sin(phi));
            }
        }
        this.position.needsUpdate = true;
        this.pipe.computeVertexNormals();
        for (let i = 0; i < this.drops.count; i++) {
            const d = this.droplet;
            const t = (i * 0.618 + time * 0.0038) % 1;
            const phi = i * 2.4;
            if (grains) {
                d.position.lerpVectors(from, to, t * t);
                d.position.x += Math.cos(phi) * 0.47;
                d.position.z += Math.sin(phi) * 0.47;
                d.scale.setScalar(width * (0.46 + 0.4 * Math.cos(phi)));
            } else {
                d.position.copy(to);
                d.position.x += Math.cos(phi) * (0.05 + t * 0.86);
                d.position.z += Math.sin(phi) * (0.05 + t * 0.86);
                d.position.y += 3 * t * (1 - t);
                d.scale.setScalar(0.55 * width * Math.sin(t * Math.PI));
                d.scale.y *= 1.3;
            }
            d.updateMatrix();
            this.drops.setMatrixAt(i, d.matrix);
        }
        this.drops.instanceMatrix.needsUpdate = true;
    }
}
