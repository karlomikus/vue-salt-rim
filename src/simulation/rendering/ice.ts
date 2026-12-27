import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { capacity, iceLayout, iceRadius, maxPieces, radiusAt, type Profile } from "@/simulation/rendering/profiles";
import type { Ice as IceMix } from "../core/ice";
import type { IceKind } from "@/simulation/rendering/types";

function iceMaterial(kind: IceKind) {
    const m = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        defines: { SPHERE: kind === "sphere" ? 1 : 0 },
        vertexShader: `
            varying vec3 n,v,local;
            void main(){
                local=position;
                mat4 shape=modelViewMatrix;
                vec3 N=normal;
                #ifdef USE_INSTANCING
                    shape=shape*instanceMatrix;
                    N=mat3(instanceMatrix)*N;
                #endif
                n=normalize(normalMatrix*N);
                vec4 p=shape*vec4(position,1.);
                v=-p.xyz;
                gl_Position=projectionMatrix*p;
            }`,
        fragmentShader: `
            varying vec3 n,v,local;
            void main(){
                vec3 N=normalize(n);
                vec3 V=normalize(v);
                vec3 R=reflect(-V,N);
                float rim=pow(1.-abs(dot(N,V)),2.5);
                float shine=pow(abs(dot(R,normalize(vec3(-.55,.57,.64)))),18.);
                #if SPHERE == 1
                    float strip=pow(max(0.,1.-abs(R.x+.57)),13.)*max(0.,R.y+.24);
                    strip+=pow(max(0.,dot(R,normalize(vec3(.48,.31,.53)))),21.)*.47;
                #else
                    float strip=pow(abs(cos(1.2+R.x*7.4+R.z*3.7)),29.);
                #endif
                vec3 q=local*2.;
                float veil=.5+.5*sin(q.x+q.z*2.+sin(q.y*5.+2.*q.z)+sin(q.x*5.-q.y));
                float vein=pow(abs(sin(q.x+q.y*1.7+q.z*.7+.073*sin(q.x*9.+q.y*5.)+.12*cos(q.z*8.))),133.);
                float depth=clamp(.33+N.y*.26+rim*.51+veil*.24,0.,1.);
                vec3 color=mix(vec3(.19,.36,.43),vec3(.88,.967,.998),depth);
                float light=(.31*rim+shine*.78+vein*.19+strip*.56)*(gl_FrontFacing?1.:.57);
                gl_FragColor=vec4(color+vec3(light),min(.90,.192+veil*.13+light));
            }`,
    });
    m.forceSinglePass = true;
    return m;
}

export function crystals(kind: IceKind, count: number) {
    const geometry = kind === "sphere" ? new T.SphereGeometry(1, 28, 20) : new RoundedBoxGeometry(1.59, 1.58, 1.58, kind === "crushed" ? 1 : 2, kind === "block" ? 0.105 : 0.25);
    if (kind !== "sphere") {
        const p = geometry.getAttribute("position");
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i),
                y = p.getY(i),
                z = p.getZ(i);
            const f = 1 + (kind === "crushed" ? 0.13 : kind === "block" ? 0.012 : 0.043) * Math.sin(x * 3 + z * 2.1 + y * 1.8);
            p.setXYZ(i, x * f, y * f, z * f);
        }
        p.needsUpdate = true;
        geometry.computeVertexNormals();
    }
    const mesh = new T.InstancedMesh(geometry, iceMaterial(kind), count);
    mesh.renderOrder = 2;
    mesh.frustumCulled = false;
    return mesh;
}

function immersedCrystals(kind: IceKind) {
    const mesh = crystals(kind, maxPieces);
    // The drink and foam are drawn later. Preserve the depth of ice faces
    // above the surface while letting the nearer liquid wall tint them.
    mesh.material.depthWrite = true;
    mesh.name = kind;
    return mesh;
}

interface Batch {
    mesh: ReturnType<typeof immersedCrystals>;
    pieces: Crystal[];
    kind: IceKind;
    radius: number;
    wallRadius: number;
    mass: number;
    cover: number;
    floor: number;
    ceiling: number;
}

interface Crystal {
    batch: Batch;
    position: T.Vector3;
    speed: T.Vector3;
    turn: number;
    falling: boolean;
}

// The lowest possible centre must clear the floor, the shoulder of a stemmed
// glass and any narrow waist on the way down. The tangent to a sloping wall
// need not coincide with the end of a frustum.
export function iceFloor(profile: Profile, r: number) {
    let floor = profile[0]![0] + r;
    for (let i = 1; i < profile.length; i++) {
        const [y, a] = profile[i - 1]!,
            [top, b] = profile[i]!;
        if (a >= r) continue;
        floor = Math.max(floor, y + Math.sqrt(r * r - a * a));
        if (b <= a) continue;
        const slope = (b - a) / (top - y);
        const x = r / Math.hypot(1, slope);
        if (a < x && x < b) floor = Math.max(floor, y + (x - a) / slope + x * slope);
    }
    return floor;
}

export function iceClearance(profile: Profile, y: number, r: number) {
    let radial = Infinity;
    for (let i = 1; i < profile.length; i++) {
        const [bottom, a] = profile[i - 1]!,
            [top, b] = profile[i]!;
        if (top < y - r) continue;
        if (bottom > y + r) break;
        const slope = (b - a) / (top - bottom);
        const d = Math.min(top - y, Math.max(bottom - y, (-r * slope) / Math.hypot(1, slope)));
        radial = Math.min(radial, a + (y + d - bottom) * slope - Math.sqrt(Math.max(0, r * r - d * d)));
    }
    return Math.max(0, radial);
}

// The cut block rests on a flat face. Find the lowest section reachable
// from the rim that still accommodates its horizontal diagonal.
function blockFloor(profile: Profile, diagonal: number) {
    for (let i = profile.length - 1; i > 0; i--) {
        const [bottom, r] = profile[i - 1]!;
        if (r >= diagonal) continue;
        const [top, s] = profile[i]!;
        return bottom + ((top - bottom) * (diagonal - r)) / (s - r);
    }
    return profile[0]![0];
}

export class Ice {
    readonly group = new T.Group();
    private readonly profile: Profile;
    private readonly pieces: Crystal[] = [];
    private readonly batches = new Map<IceKind, Batch>();
    private readonly body = new T.Object3D();
    private readonly separation = new T.Vector3();
    private previousTop = 0;
    private settling = 0;
    private readonly volume: number;

    constructor(p: Profile) {
        this.profile = p;
        this.volume = capacity(p);
    }

    private contain(c: Crystal) {
        const { position: p, speed: v, batch } = c;
        if (p.y < batch.floor) {
            p.y = batch.floor;
            if (v.y < 0) v.y *= -0.184;
        }
        if (p.y <= batch.ceiling || v.y > 0) c.falling = false;
        if (!c.falling && p.y > batch.ceiling) {
            p.y = batch.ceiling;
            if (v.y > 0) v.y *= -0.17;
        }
        let max: number;
        if (batch.kind === "block") {
            const half = batch.radius * 0.8;
            let width = Math.min(radiusAt(this.profile, p.y - half), radiusAt(this.profile, p.y + half));
            for (const [h, r] of this.profile) if (Math.abs(p.y - h) < half) width = Math.min(width, r);
            max = Math.max(0, width - batch.wallRadius);
        } else max = iceClearance(this.profile, p.y, batch.wallRadius);
        const dist = Math.hypot(p.x, p.z);
        if (dist > max) {
            const nx = p.x / dist,
                nz = p.z / dist;
            const impact = Math.max(0, v.x * nx + v.z * nz) * 1.28;
            p.x = nx * max;
            p.z = nz * max;
            v.x -= nx * impact;
            v.z -= nz * impact;
        }
    }

    // A bounded set of sphere contacts. Collision handling has no effect on the
    // actual dilution or volume, which are always supplied by the recipe engine.
    private step(dt: number, top: number, agitation: number, t: number) {
        const pieces = this.pieces;
        for (let i = 0; i < pieces.length; i++) {
            const b = pieces[i]!,
                p = b.position,
                v = b.speed;
            const r = b.batch.radius;
            const submerged = top - b.batch.cover - p.y;
            v.y += dt * (submerged < -0.8 * r ? -380 : (submerged - 0.56 * r) * 174 - v.y * 10);
            v.x += (-v.x * 5 + agitation * (Math.cos(t * 0.013 + i) * 73 + p.z * 54)) * dt;
            v.z += (-v.z * 5 + agitation * (Math.sin(t * 0.019 + i) * 73 - p.x * 54)) * dt;
            p.addScaledVector(v, dt);
            b.turn += dt * (0.018 * v.length() + agitation * 0.85);
        }
        for (let pass = 0; pass < 3; pass++) {
            for (let i = 0; i < pieces.length; i++) {
                const a = pieces[i]!;
                for (let j = i + 1; j < pieces.length; j++) {
                    const b = pieces[j]!;
                    const d = this.separation.subVectors(a.position, b.position);
                    const dist = d.length();
                    const touching = a.batch.radius + b.batch.radius;
                    if (dist >= touching) continue;
                    if (dist === 0) d.set(0, 1, 0);
                    else d.multiplyScalar(1 / dist);
                    // Larger pieces displace chips. Split correction and
                    // impulse by inverse mass, even across different meshes.
                    const w = b.batch.mass / (a.batch.mass + b.batch.mass);
                    a.position.addScaledVector(d, (touching - dist) * w);
                    b.position.addScaledVector(d, (dist - touching) * (1 - w));
                    const impact = Math.min(0, d.dot(a.speed) - d.dot(b.speed)) * 1.22;
                    a.speed.addScaledVector(d, -impact * w);
                    b.speed.addScaledVector(d, impact * (1 - w));
                }
                this.contain(a);
            }
        }
    }

    // Fit the visual proxies into crowded vessels. In narrow glasses large
    // pieces form a column, while chips can share a layer. The liquid surface
    // always uses the full displacement from the engine.
    private fit(groups: ReturnType<typeof iceLayout>, ml: number) {
        const [height, width] = this.profile.at(-1)!;
        const depth = height - this.profile[0]![0];
        let stack = 0;
        for (const g of groups) {
            const r = iceRadius(g.kind, g.ml / g.count);
            const columns = Math.max(1, Math.floor(0.61 * (width / r) ** 2));
            stack += 2 * r * Math.ceil(g.count / columns);
        }
        // Scaling also creates lateral room beside a neighbour. Distribute
        // the compression between the vertical and lateral axes.
        return Math.min(1, Math.sqrt(depth / stack), Math.cbrt((this.volume * 0.43) / ml));
    }

    private sync(kind: IceKind, count: number, mass: number, scale: number, top: number, drop: boolean, cover: number) {
        const rim = this.profile.at(-1)!;
        const base = this.profile[0]![0];
        // A square block can clear the lip yet wedge halfway down a tapered
        // highball. Allow clearance down to the lower quarter of the cavity.
        const clearance = kind === "block" ? radiusAt(this.profile, base + (rim[0] - base) * 0.24) / 1.14 : Infinity;
        const radius = Math.min(clearance, rim[1] * 0.855, (rim[0] - base) * 0.387, iceRadius(kind, mass) * scale);
        let batch = this.batches.get(kind);
        if (!batch) {
            batch = { mesh: immersedCrystals(kind), pieces: [], kind, mass, cover, radius, wallRadius: 0, floor: 0, ceiling: 0 };
            this.group.add(batch.mesh);
            this.batches.set(kind, batch);
        }
        if (Math.abs(radius - batch.radius) > 0.011 || count !== batch.pieces.length) this.settling = 1.22;
        batch.mass = mass;
        batch.cover = cover;
        batch.radius = radius;
        batch.wallRadius = radius * (kind === "sphere" ? 1 : kind === "block" ? 1.14 : 1.102);
        batch.floor = kind === "block" ? blockFloor(this.profile, batch.wallRadius) + radius * 0.81 : iceFloor(this.profile, batch.wallRadius);
        batch.ceiling = Math.max(batch.floor, rim[0] - radius * 0.67);
        batch.mesh.count = count;
        const pieces = batch.pieces;
        if (pieces.length > count) pieces.length = count;
        while (pieces.length < count) {
            const i = pieces.length + this.pieces.length,
                phi = i * 2.4;
            const y = drop ? rim[0] + 2 + (i % 5) * radius : Math.max(base + radius, top - cover - radius * 0.4) + (i % 3) * radius * 0.3;
            const d = Math.max(0, rim[1] - radius) * (0.34 + (0.59 * (i % 3)) / 2);
            pieces.push({ batch, position: new T.Vector3(d * Math.cos(phi), y, d * Math.sin(phi)), speed: new T.Vector3(0, drop ? -16 : 0, 0), turn: i * 1.1 + 0.22, falling: drop });
        }
        this.pieces.push(...pieces);
    }

    update(kind: IceKind, ml: number, top: number, dt: number, t: number, agitation: number, drop: boolean, mix?: IceMix) {
        for (const [key, batch] of this.batches) {
            if (ml && (mix ? mix[key] : kind === key)) continue;
            batch.mesh.removeFromParent();
            batch.mesh.geometry.dispose();
            batch.mesh.material.dispose();
            batch.mesh.dispose();
            this.batches.delete(key);
            this.settling = 1.22;
        }
        this.pieces.length = 0;
        if (!ml) return false;
        if (agitation > 0.02 || Math.abs(top - this.previousTop) > 0.014) this.settling = 1.22;
        const groups = iceLayout(kind, ml, mix);
        const scale = mix ? this.fit(groups, ml) : 1;
        // A cap of chips displaces the whole pieces below it. The packing
        // fraction leaves small interstices for the drink between the chips.
        const cover = mix?.crushed ? mix.crushed / (0.7 * Math.PI * radiusAt(this.profile, top) ** 2) : 0;
        for (const g of groups) this.sync(g.kind, g.count, g.ml / g.count, scale, top, drop, g.kind === "crushed" ? 0 : cover);
        if (this.settling <= 0) return false;
        this.previousTop = top;
        const numSteps = Math.max(1, Math.ceil(Math.min(dt, 0.16) * 120));
        for (let i = 0; i < numSteps; i++) this.step(Math.min(dt, 0.16) / numSteps, top, agitation, t);
        const o = this.body;
        for (const { pieces, mesh, kind, radius } of this.batches.values()) {
            for (const [i, cube] of pieces.entries()) {
                o.position.copy(cube.position);
                if (kind === "block") o.rotation.set(agitation * 0.14, cube.turn + 0.21, agitation * 0.11);
                else o.rotation.set(cube.turn * 0.65, cube.turn, cube.turn * 0.28);
                o.scale.setScalar(radius);
                o.updateMatrix();
                mesh.setMatrixAt(i, o.matrix);
            }
            mesh.instanceMatrix.needsUpdate = true;
        }
        this.settling -= dt;
        return this.settling > 0;
    }
}
