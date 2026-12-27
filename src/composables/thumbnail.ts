import type { components } from "@/api/api";

type Image = Pick<components["schemas"]["Image"], "url" | "thumb_url">;

// Bar Assistant returns paths for generated thumbnails and complete URLs for originals.
export function thumbnail(image?: Image | null) {
    return image?.thumb_url ? window.srConfig.API_URL + image.thumb_url : image?.url || "/no-cocktail.jpg";
}
