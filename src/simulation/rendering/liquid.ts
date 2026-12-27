import * as T from "three";
import { part, release, tau } from "@/simulation/rendering/geometry";
import { tiltedLevel } from "@/simulation/rendering/gravity";
import { capGeometry, cutSurface } from "@/simulation/rendering/surface";
import { capacity, level, radiusAt, type Profile } from "@/simulation/rendering/profiles";
import type { VesselView } from "@/simulation/rendering/types";

function fluidMaterial(surface: boolean) {
    const m = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: surface ? T.DoubleSide : T.FrontSide,
        blending: surface ? T.NormalBlending : T.CustomBlending,
        blendSrc: T.SrcAlphaFactor,
        blendDst: T.ConstantColorFactor,
        blendSrcAlpha: T.OneFactor,
        blendDstAlpha: T.OneMinusSrcAlphaFactor,
        uniforms: {
            tint: { value: new T.Color() },
            density: { value: 0.67 },
            upper: { value: new T.Color() },
            lower: { value: new T.Color() },
            exposed: { value: true },
            syrup: { value: 0 },
            axis: { value: new T.Vector3(0, 1, 0) },
            low: { value: 0 },
            high: { value: 0 },
            foam: { value: 0 },
            slush: { value: 0 },
            ripple: { value: 0 },
            now: { value: 0 },
        },
        defines: { SURFACE: surface ? 1 : 0 },
        vertexShader: `
            varying vec3 localPoint;
            varying vec3 n;
            varying vec3 v;
            void main(){
                localPoint=position;
                vec4 p=modelViewMatrix*vec4(position,1.);
                n=normalMatrix*normal;
                v=-p.xyz;
                gl_Position=projectionMatrix*p;
            }
        `,
        fragmentShader: `
            varying vec3 localPoint;
            varying vec3 n;
            varying vec3 v;
            uniform vec3 tint;
            uniform float density;
            uniform vec3 upper;
            uniform vec3 lower;
            uniform bool exposed;
            uniform float syrup;
            uniform vec3 axis;
            uniform float low;
            uniform float high;
            uniform float now;
            uniform float ripple;
            uniform float foam;
            uniform float slush;
            float random(vec2 p){return fract(sin(dot(p,vec2(17.71,253.33)))*41326.27);}
            // A few larger cavities and much finer aeration. Small foam cells
            // fade below a pixel rather than shimmering when viewed obliquely.
            float flecks(vec2 p){
                vec2 cell=floor(p);
                float seed=random(cell);
                vec2 offset=vec2(seed,random(cell.yx+.17))*.32+.34;
                float d=length(fract(p)-offset)-(.08+seed*.15);
                float pixel=length(fwidth(p));
                float width=.026+min(.14,pixel*.26);
                float hole=1.-smoothstep(-width,width,d);
                float edge=1.-smoothstep(.0,width*1.18,abs(d));
                float grain=random(floor(gl_FragCoord.xy))-.5;
                return .93+grain*.064+(.12*edge-hole*.21)*(1.-smoothstep(.38,1.24,pixel));
            }
            // In very dark drinks the liquid between the bubbles tints
            // the head. Use the same relative hue on the surface and sides.
            vec3 foamTone(){
                float peak=max(tint.r,max(tint.g,tint.b));
                vec3 head=vec3(.65,.49,.25)+.31*tint/max(peak,.002);
                return mix(head,vec3(1.,.94,.82),smoothstep(.025,.24,peak));
            }
            void main(){
                float y=dot(axis,localPoint);
                float edge=high-y;
                float alpha=density;
                float span=max(.001,high-low);
                float h=clamp((y-low)/span,0.,1.);
                vec3 color=tint;
                if(syrup>0.){
                    // A late drizzle sinks through the base. Vary the front
                    // in vessel coordinates so it follows a rotating glass.
                    vec2 p=localPoint.xz;
                    float plume=.05*sin(p.x*2.9+p.y)+.028*sin(p.y*3.2-p.x*5.);
                    float z=h+4.*h*(1.-h)*plume;
                    float fade=smoothstep(syrup*.32,min(1.,.44+syrup*2.7),z);
                    vec3 pool=mix(lower,upper,fade*fade);
                    pool=mix(pool,tint,.28*sin(h*3.14159));
                    color=mix(tint,pool,smoothstep(0.,.055,syrup));
                } else {
                    // At a liquid-liquid interface the two adjacent colours
                    // diffuse slightly. Only air-exposed surfaces catch a rim.
                    float band=min(.13,span*.16);
                    float towardBase=1.-smoothstep(0.,band,y-low);
                    color=mix(color,lower,towardBase*.33);
                    if(!exposed){
                        // A float over an aerated base bleeds farther than
                        // gently stacked liqueurs. Leave physical volumes alone.
                        float phi=atan(localPoint.x,localPoint.z+.0001);
                        float streak=pow(.5+.5*sin(9.*phi+sin(17.*phi)+edge*1.8),4.);
                        float air=smoothstep(0.,.35,foam);
                        float spread=min(span*.46,band+(1.+1.1*streak)*air);
                        float bias=mix(.36,.88,air)*(1.-smoothstep(0.,spread,edge));
                        vec3 blend=mix(sqrt(color),sqrt(upper),bias);
                        color=blend*blend;
                    }
                }
                if(slush>0.){
                    vec2 grain=(localPoint.xy+localPoint.z*vec2(.53,.87))*6.5;
                    float ice=flecks(grain);
                    color=mix(color, mix(color,vec3(1.,.98,.93),.29)*ice*ice,slush);
                    alpha=mix(alpha,.96,slush);
                }
                #if SURFACE == 1
                    alpha=mix(alpha,1.,.16);
                    if(exposed){
                        float dist=length(localPoint.xz);
                        float azimuth=atan(localPoint.x,localPoint.z+.0001);
                        float wave=sin(dist*6.-now*.019+sin(azimuth*3.+now*.007))*.5+.5;
                        float vortex=.5+.5*sin(azimuth*2.-now*.018+dist*1.62);
                        color=mix(color*1.09,vec3(1.,.89,.67),.032+ripple*(pow(wave,5.)*.22+vortex*.12));
                        color*=1.-ripple*.32*exp(-dist*dist*.5);
                        color+=vec3(.09,.098,.12)*pow(abs(sin(localPoint.x*.94-.5+wave*ripple*.25)),19.);
                        if(foam>.01){
                            float air=smoothstep(.0,.86,foam);
                            vec2 grid=localPoint.xz*3.8+ripple*.21*vec2(wave,vortex);
                            float textureValue=flecks(grid);
                            color=mix(color,foamTone()*textureValue,.93*air);
                            alpha=mix(alpha,1.,.87*air);
                        }
                    } else {
                        alpha*=.62;
                    }
                #else
                    if(y<low||edge<0.)discard;
                    float incidence=abs(dot(normalize(n),normalize(v)));
                    float rim=exposed ? 1.-smoothstep(.012,.066,edge) : 0.;
                    float side=1.-incidence;
                    // The optical path is longest through the middle. Short
                    // paths at the wall and a refracted band near the foot
                    // let the backlight through, especially in clear spirits.
                    float transmission=1.-smoothstep(.79,.995,density);
                    float path=incidence*(1.-.48*h);
                    float glint=pow(max(0.,1.-abs(h-.074)*11.),2.);
                    float beam=pow(.5+.5*sin(localPoint.x*1.2+localPoint.z*.77+h*.9),4.);
                    float light=.65+.43*h+.33*side+beam*(.16+transmission*.36);
                    light+=glint*(.13+.61*transmission)+.18*(1.-smoothstep(0.,.42,edge));
                    color=pow(max(color,vec3(.0001)),vec3(1.+transmission*(.48*path-.26*side-.14*glint)));
                    color*=light;
                    // Fine suspended bubbles lighten a shaken sour below
                    // its head. Dark coffee still absorbs most of the light.
                    float haze=smoothstep(.5,.85,foam)*smoothstep(.05,.34,color.g);
                    color=mix(color,vec3(1.,.94,.72),haze*(.22+.18*h));
                    alpha=mix(alpha,1.,.32*rim+.18*side*side);
                    color+=vec3(1.,.9,.68)*rim*.20;
                    color+=vec3(.07,.045,.01)*pow(side,5.);
                    if(exposed && foam>.01){
                        float air=smoothstep(.0,.88,foam);
                        float head=min(span*.24,.035+air*.33);
                        float line=(1.-smoothstep(head,head+min(.10,span*.12),edge))*sqrt(air);
                        color=mix(color,foamTone()*flecks(localPoint.xy*4.4),line);
                        alpha=mix(alpha,.97,line);
                    }
                #endif
                gl_FragColor=vec4(color,alpha);
                #include <colorspace_fragment>
            }
        `,
    });
    m.forceSinglePass = true;
    return m;
}

class Portion {
    readonly group = new T.Group();
    readonly body = fluidMaterial(false);
    readonly surface = fluidMaterial(true);
    readonly disk: T.BufferGeometry;

    constructor(p: Profile, index: number) {
        const profile: Profile = [[p[0]![0], 0], ...p];
        const geo = new T.LatheGeometry(
            profile.map(([y, r]) => new T.Vector2(r * 0.993, y)),
            52,
        );
        part(this.group, this.body, geo).renderOrder = 4 + index * 2;
        this.disk = capGeometry(p);
        const cap = part(this.group, this.surface, this.disk);
        cap.renderOrder = 5 + index * 2;
        cap.frustumCulled = false;
    }
}

export class Liquid {
    readonly group = new T.Group();
    readonly nominal: number;
    private layers: Portion[] = [];
    private readonly p: Profile;
    private readonly up = new T.Vector3();
    private readonly inverse = new T.Quaternion();
    private readonly pivot = new T.Object3D();
    private readonly fizz = new T.InstancedMesh(
        new T.SphereGeometry(1, 7, 5),
        new T.MeshBasicMaterial({ color: "#fff8e8", opacity: 0.62, transparent: true, depthWrite: false }),
        64,
    );
    top = 0;

    constructor(profile: Profile) {
        this.p = profile;
        this.nominal = capacity(profile);
        this.fizz.renderOrder = 24;
        this.fizz.frustumCulled = false;
        this.group.add(this.fizz);
    }

    update(state: VesselView, time: number, wave: number) {
        const ml = state.ml;
        const amount = Math.min(1, (ml + (state.iceMl ?? 0)) / state.capacity);
        this.top = level(this.p, amount);
        this.group.visible = ml > 0.00001;
        if (!this.group.visible) return;
        const entries = state.layers?.length ? state.layers : [state];
        while (this.layers.length < entries.length) {
            const portion = new Portion(this.p, this.layers.length);
            this.group.add(portion.group);
            this.layers.push(portion);
        }
        while (this.layers.length > entries.length) release(this.layers.pop()!.group);
        this.group.getWorldQuaternion(this.inverse);
        const n = this.up
            .set(wave * 0.12 * Math.sin(time * 0.017), 1, wave * 0.093 * Math.cos(time * 0.013))
            .normalize()
            .applyQuaternion(this.inverse.invert());
        let total = 0,
            low = tiltedLevel(this.p, n, 0);
        for (let i = 0; i < entries.length; i++) {
            const last = i === entries.length - 1;
            const entry = entries[i]!,
                part = this.layers[i]!;
            total += entry.ml;
            const high = tiltedLevel(this.p, n, amount * (last ? 1 : total / ml));
            const foam = state.foam ?? 0;
            const density = entry.opacity ?? state.opacity ?? 0.64;
            for (const mat of [part.body, part.surface]) {
                const u = mat.uniforms;
                u.tint!.value.set(entry.color);
                u.exposed!.value = last;
                u.upper!.value.set(state.gradient?.top ?? entries[i + 1]?.color ?? entry.color);
                u.lower!.value.set(state.gradient?.bottom ?? entries[i - 1]?.color ?? entry.color);
                u.syrup!.value = state.gradient?.fraction ?? 0;
                u.density!.value = density;
                u.axis!.value.copy(n);
                u.low!.value = low;
                u.high!.value = high;
                u.now!.value = time;
                u.ripple!.value = wave;
                u.foam!.value = foam;
                u.slush!.value = Math.min(1, (2.4 * (state.slushMl ?? 0)) / (ml + (state.iceMl ?? 0)));
            }
            // A submerged ice facet should transmit the pigment's hue.
            // Use per-channel destination factors in display space in the
            // existing pass, keeping the ice's reflected detail.
            const through = part.body.blendColor.copy(part.body.uniforms.tint!.value).convertLinearToSRGB();
            through
                .multiplyScalar(0.88)
                .addScalar(0.12)
                .multiplyScalar(1 - density);
            cutSurface(this.p, n, high, part.disk);
            low = high;
        }
        this.fizz.visible = !!state.bubbles && n.y > 0.96;
        if (!this.fizz.visible) return;
        this.fizz.count = Math.round(64 * state.bubbles!);
        const base = this.p[0]![0];
        const dummy = this.pivot;
        for (let i = 0; i < this.fizz.count; i++) {
            const t = (i * 0.61803398 + time * (0.00027 + (i % 7) * 0.000053)) % 1;
            const y = base + (this.top - base) * t;
            const r = radiusAt(this.p, y) * (0.43 + 0.53 * Math.abs(Math.sin(i * 81)));
            const phi = i * 0.382 * tau + 0.035 * Math.sin(i + time * 0.009);
            dummy.position.set(r * Math.cos(phi), y, r * Math.sin(phi));
            dummy.scale.setScalar((0.028 + 0.046 * Math.abs(Math.cos(i * 73))) * Math.sin(t * Math.PI) ** 0.4);
            dummy.updateMatrix();
            this.fizz.setMatrixAt(i, dummy.matrix);
        }
        this.fizz.instanceMatrix.needsUpdate = true;
    }
}
