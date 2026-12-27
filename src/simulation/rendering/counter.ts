import * as T from "three";
import { block, enamel, halfPi, part } from "@/simulation/rendering/geometry";
import type { Studio } from "@/simulation/rendering/studio";
import type { CounterMaps } from "./counterMaps";

function surfaceMap(image: HTMLImageElement, anisotropy = 1) {
    const texture = new T.Texture(image);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
    return texture;
}

export function counter(studio: Studio, { wall, grain: wood, pad: mat }: CounterMaps) {
    const scene = studio.scene;
    const viewer = !mat;
    const backdrop = part(scene, new T.MeshBasicMaterial({ map: surfaceMap(wall), color: viewer ? "#907f6e" : "#ffffff", toneMapped: false }), new T.PlaneGeometry(224, 74), 0, 28, -40);
    if (viewer) {
        backdrop.scale.setScalar(1.6);
    }
    const grain = surfaceMap(wood, 4);
    const board = part(
        scene,
        new T.MeshStandardMaterial({ color: "#afadac", map: grain, bumpMap: grain, bumpScale: 0.057, roughness: 0.717 }),
        new T.PlaneGeometry(164, 88),
        0,
        -0.13,
        1,
    );
    board.rotation.x = -halfPi;
    board.receiveShadow = true;
    block(scene, enamel("#23170f"), [166, 0.85, 4], [0, -0.03, -33], 0.12);
    block(scene, studio.brass, [166, 0.12, 0.18], [0, 0.17, -30.9]);
    if (mat) {
        const surface = surfaceMap(mat, 4);
        const pad = part(
            scene,
            new T.MeshStandardMaterial({ map: surface, bumpMap: surface, bumpScale: 0.062, roughness: 0.78, alphaTest: 0.5 }),
            new T.PlaneGeometry(59, 19.67),
            0,
            -0.02,
            6.7,
        );
        pad.rotation.x = -halfPi;
        pad.receiveShadow = true;
    }
}
