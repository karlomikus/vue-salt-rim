import * as T from "three";
import { enamel, halfPi, part, release, texture } from "@/simulation/rendering/geometry";

// A small linear HDR panorama made of studio softboxes, dark flags, a bar
// shelf and warm practical lights. Shared by the metals and the glass shader.
const w = 512,
    h = 256;
const studioPixels = (() => {
    const pixels = new Uint16Array(w * h * 4);
    const strip = (n: number, c: number, r: number) => {
        const x = Math.abs(n - c) / r;
        return x > 1.5 ? 0 : 1 / (1 + x ** 6);
    };
    // The light strips separate into horizontal and vertical profiles. Compute
    // them per column / row once, while the recipe and textures are loading.
    const columns = Array.from({ length: w }, (_, x) => {
        const u = (x + 0.5) / w;
        return {
            room: 0.52 + 0.4 * Math.cos(u * 19) ** 6 + 0.09 * Math.sin(u * 113),
            warm: 6.2 * strip(u, 0.313, 0.023) + 4.9 * strip(u, 0.357, 0.006) + 7 * strip(u, 0.118, 0.009) + 5.65 * strip(u, 0.86, 0.026),
            shelf: strip(u, 0.5, 0.24),
            lamp: 3.5 * strip(u, 0.472, 0.027),
            cool: 3.3 * strip(u, 0.586, 0.034) + 10.9 * strip(u, 0.68, 0.009) + 4.6 * strip(u, 0.702, 0.004) + 6 * strip(u, 0.973, 0.017),
            floor: 0.09 + 0.18 * Math.sin(u * 14) ** 2,
        };
    });
    for (let y = 0; y < h; y++) {
        const v = (y + 0.5) / h;
        const back = 0.1 + Math.max(0, v - 0.49) * 0.75;
        const warmBand = strip(v, 0.641, 0.191);
        const shelf = 3.3 * strip(v, 0.82, 0.055);
        const edge = 0.92 * strip(v, 0.5, 0.008);
        const lamp = strip(v, 0.582, 0.12);
        const coolBand = strip(v, 0.626, 0.213);
        const ceiling = 1.2 * strip(v, 0.9, 0.08);
        const base = strip(v, 0.33, 0.132);
        for (let x = 0; x < w; x++) {
            const light = columns[x]!;
            const room = back * light.room;
            const warm = light.warm * warmBand + shelf * light.shelf + edge + light.lamp * lamp;
            const cool = light.cool * coolBand + ceiling;
            const floor = base * light.floor;
            const i = (y * w + x) * 4;
            pixels[i] = T.DataUtils.toHalfFloat(room + warm + cool * 0.76 + floor);
            pixels[i + 1] = T.DataUtils.toHalfFloat(room * 0.96 + warm * 0.75 + cool * 0.9 + floor * 0.54);
            pixels[i + 2] = T.DataUtils.toHalfFloat(room * 0.93 + warm * 0.48 + cool + floor * 0.32);
            pixels[i + 3] = 0x3c00;
        }
    }
    return pixels;
})();

function panorama() {
    const tex = new T.DataTexture(studioPixels, w, h, T.RGBAFormat, T.HalfFloatType);
    tex.mapping = T.EquirectangularReflectionMapping;
    tex.wrapS = T.RepeatWrapping;
    tex.generateMipmaps = true;
    tex.magFilter = T.LinearFilter;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.needsUpdate = true;
    return tex;
}

// A dedicated glass pass can refract transparent liquid and ice, both of which
// are absent from the opaque-only transmission buffer of MeshPhysicalMaterial.
function crystal(background: T.IUniform<T.FramebufferTexture>, studioMap: T.DataTexture, thickness: number) {
    const material = new T.ShaderMaterial({
        uniforms: { background, studioMap: { value: studioMap }, thickness: { value: thickness } },
        vertexShader: `
            varying vec3 n;
            varying vec3 eye;
            varying vec3 nv;
            void main(){
                vec4 p=modelViewMatrix*vec4(position,1.);
                nv=normalMatrix*normal;
                n=vec3(vec4(nv,0.)*viewMatrix);
                eye=cameraPosition-(modelMatrix*vec4(position,1.)).xyz;
                gl_Position=projectionMatrix*p;
            }
        `,
        fragmentShader: `
            varying vec3 n;
            varying vec3 nv;
            varying vec3 eye;
            uniform sampler2D background;
            uniform sampler2D studioMap;
            uniform float thickness;
            void main(){
                vec3 N=normalize(n);
                vec3 V=normalize(eye);
                vec3 R=reflect(-V,N);
                vec2 uv=vec2(atan(R.z,R.x)*.159154943+.5,asin(clamp(R.y,-1.,1.))*.318309886+.5);
                vec3 light=texture2D(studioMap,uv,-.34).rgb;
                float d=clamp(dot(N,V),0.,1.);
                float rim=pow(1.-d,3.5);
                vec2 size=vec2(textureSize(background,0));
                vec2 frag=gl_FragCoord.xy/size;
                vec2 shift=normalize(nv).xy*thickness*(.002+.017*(1.-d))*vec2(size.y/size.x,1.);
                vec3 base=texture2D(background,frag-shift).rgb;
                base.r=texture2D(background,frag-shift*.94).r;
                base.b=texture2D(background,frag-shift*1.06).b;
                float edge=pow(1.-d,1.65);
                vec3 tint=mix(vec3(.995,1.,.998),vec3(.64,.84,.85),edge);
                float reflectivity=.057+.52*rim;
                // Small convex details have subpixel normals. Filter the
                // panorama, then compress very bright grazing reflections.
                // Keep the bright strips but limit the broad grey reflection
                // that washes out coffee and transparent bitters.
                float strip=smoothstep(.25,1.8,max(light.r,max(light.g,light.b)));
                vec3 highlights=light*reflectivity*mix(.34,1.,strip);
                vec3 result=base*base*tint*(1.-reflectivity)+highlights/(1.+highlights*.8);
                float polish=smoothstep(1.,2.9,thickness);
                float upward=smoothstep(.52,.99,abs(N.y));
                result+=(vec3(.053,.075,.08)*edge*edge+vec3(.18,.21,.21)*rim)*(1.-.77*upward);
                result+=polish*vec3(.041,.055,.062)*(.43+edge)*(1.-.71*upward);
                gl_FragColor=vec4(sqrt(result),1.);
            }
        `,
    });
    material.userData.crystal = true;
    return material;
}

export class Studio {
    readonly scene = new T.Scene();
    readonly camera = new T.PerspectiveCamera(32, 1, 1, 400);
    readonly renderer: T.WebGLRenderer;
    private readonly key = new T.DirectionalLight("#ffe1ba", 1.46);
    private readonly environment = panorama();
    private readonly background = { value: new T.FramebufferTexture(1, 1) };
    readonly glass = crystal(this.background, this.environment, 1);
    readonly heavy = crystal(this.background, this.environment, 2.9);
    readonly steel = enamel("#c5c8cb", 0.205, 0.967);
    readonly nickel = enamel("#d1d4da", 0.155, 0.99);
    readonly copper = enamel("#f9a879", 0.225, 0.97);
    readonly brass = enamel("#ffcf7a", 0.223, 0.93);
    readonly rubber = enamel("#181919", 0.52, 0.24);
    readonly wood = enamel("#874529", 0.52);
    readonly shadow = new T.MeshBasicMaterial({
        map: texture(128, 128, (ctx) => {
            const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
            grad.addColorStop(0, "rgba(6,4,3,.96)");
            grad.addColorStop(0.44, "rgba(9,6,4,.7)");
            grad.addColorStop(1, "rgba(5,4,3,0)");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, 128, 128);
        }),
        transparent: true,
        depthWrite: false,
    });
    readonly caustic = new T.MeshBasicMaterial({
        map: texture(128, 128, (ctx) => {
            const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
            grad.addColorStop(0, "rgba(9,5,3,.59)");
            grad.addColorStop(0.29, "rgba(22,12,4,.41)");
            grad.addColorStop(0.46, "rgba(112,83,49,.5)");
            grad.addColorStop(0.53, "rgba(251,202,124,.27)");
            grad.addColorStop(0.577, "rgba(15,9,6,.48)");
            grad.addColorStop(1, "rgba(5,4,3,0)");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, 128, 128);
        }),
        transparent: true,
        depthWrite: false,
    });
    readonly shared: Set<T.Material> = new Set(Object.values(this).filter((v): v is T.Material => v instanceof T.Material));
    width = 0;
    height = 0;

    constructor(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
        const renderer = (this.renderer = new T.WebGLRenderer({ canvas, context, antialias: true, alpha: false }));
        renderer.autoClear = false;
        renderer.setClearColor("#231a17");
        renderer.toneMapping = T.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.86;
        this.scene.environment = this.environment;
        this.scene.environmentIntensity = 0.43;
        const key = this.key;
        key.position.set(-22, 52, -19);
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        Object.assign(key.shadow.camera, { left: -41, right: 41, bottom: -42, top: 42, near: 0.5, far: 116 });
        key.shadow.camera.updateProjectionMatrix();
        key.shadow.bias = -0.00042;
        key.shadow.normalBias = 0.034;
        key.shadow.intensity = 0.59;
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = T.PCFSoftShadowMap;
        renderer.shadowMap.autoUpdate = false;
        const rim = new T.DirectionalLight("#ffcc8b", 1.44);
        rim.position.set(22, 14, -26);
        this.scene.add(key, rim, new T.HemisphereLight("#fff6e6", "#c58c76", 0.42));
    }

    resize(width: number, height: number) {
        if (this.width === width && this.height === height) return;
        this.width = width;
        this.height = height;
        // A second sample per edge keeps glass stems and wire strainer loops
        // continuous at 1x. Bound the total work on large and high-DPI screens.
        const pixelRatio = Math.min(Math.max(window.devicePixelRatio, 1.65), 2, Math.sqrt(1800000 / (width * height)));
        this.renderer.setDrawingBufferSize(width, height, pixelRatio);
        this.background.value.dispose();
        const { width: w, height: h } = this.renderer.domElement;
        const copy = (this.background.value = new T.FramebufferTexture(w, h));
        copy.magFilter = copy.minFilter = T.LinearFilter;
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
    }

    private prepared = false;

    render() {
        if (!this.prepared) {
            // Queue shader links together before the first draw asks for their uniforms.
            this.renderer.compile(this.scene, this.camera);
            this.prepared = true;
        }
        this.renderer.clear();
        this.renderer.shadowMap.needsUpdate = true;
        this.camera.layers.set(0);
        this.renderer.render(this.scene, this.camera);
        this.renderer.copyFramebufferToTexture(this.background.value);
        this.camera.layers.set(1);
        this.renderer.render(this.scene, this.camera);
    }

    contact(r: number, glass = false) {
        const shadow = part(this.scene, glass ? this.caustic : this.shadow, new T.PlaneGeometry(3.7 * r, 3.4 * r));
        shadow.rotation.x = -halfPi;
        shadow.renderOrder = -9;
        return shadow;
    }

    release(group: T.Object3D) {
        release(group, this.shared);
    }

    dispose() {
        this.release(this.scene);
        for (const material of this.shared) material.dispose();
        this.shadow.map!.dispose();
        this.caustic.map!.dispose();
        this.key.shadow.dispose();
        this.background.value.dispose();
        this.environment.dispose();
        this.renderer.dispose();
    }
}
