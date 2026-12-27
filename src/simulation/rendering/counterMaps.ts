import backbar from "./textures/backbar.webp";
import walnut from "./textures/walnut.webp";
import mat from "./textures/mat.webp";

// Keep image decoding off the first render. Each WebGL context owns its own
// textures so leaving a lesson or switching to simple mode can release them.
async function image(url: string) {
    const asset = new Image();
    asset.src = url;
    await asset.decode();
    return asset;
}

export async function counterMaps(viewer = false) {
    const [wall, grain, pad] = await Promise.all([image(backbar), image(walnut), viewer ? undefined : image(mat)]);
    return { wall, grain, pad };
}

export type CounterMaps = Awaited<ReturnType<typeof counterMaps>>;
