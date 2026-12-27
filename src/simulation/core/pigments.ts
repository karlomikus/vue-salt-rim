// Appearance under the counter's backlight, fitted to the local reference
// photos. These are display swatches and relative tinting strengths, never
// physical measurements. A custom source colour keeps its own swatch.
const palette: Record<string, [source: string, lit: string, strength: number]> = {
    campari: ["#ca101e", "#e50609", 3.7],
    aperol: ["#fa4321", "#ff5406", 2.7],
    "sweet-vermouth": ["#80351d", "#a93305", 1.1],
    "bourbon-whiskey": ["#bb691f", "#ed7d05", 1],
    "rye-whiskey": ["#bc752b", "#e77905", 1],
    whiskey: ["#c37b2c", "#ee8c10", 1],
    cognac: ["#a34b1e", "#e7770a", 1],
    "dark-rum": ["#663118", "#be6708", 0.86],
    "grand-marnier": ["#b96725", "#ff9b0c", 1],
    "amaro-nonino": ["#c16e4b", "#e87808", 1],
    "coffee-liqueur": ["#1a0d0a", "#240c04", 1.6],
    "baileys-irish-cream": ["#efe6dc", "#e8b97f", 1],
    "blue-curacao": ["#0192fe", "#008eea", 5],
    "creme-de-violette": ["#8666b2", "#bd83dc", 9],
    "creme-de-menthe": ["#ddfdc8", "#43c342", 2],
    "creme-de-mure": ["#5f1933", "#921449", 3],
    "grenadine-syrup": ["#bb0014", "#e40417", 11],
    "cherry-heering": ["#540b0b", "#b2061d", 2],
    "simple-syrup": ["#e6dfcc", "#fff9e5", 0.18],
    "orgeat-syrup": ["#d9ca9f", "#ffd371", 1.24],
    "orange-juice": ["#ff9518", "#ffad07", 1.7],
    "cranberry-juice": ["#9c0024", "#ff3055", 1.05],
    "pineapple-juice": ["#f4d65b", "#ffbf40", 1],
    "tomato-juice": ["#c63927", "#de3009", 1.3],
    cola: ["#411919", "#681e04", 1.5],
    fino: ["#edd699", "#edbe67", 1.4],
};

export function pigment(id: string | null | undefined, swatch: string, clear: boolean) {
    const entry = id ? palette[id] : undefined;
    if (entry && entry[0] === swatch.toLowerCase()) return { color: entry[1], strength: entry[2] };
    return { color: swatch, strength: clear ? 0.16 : 1 };
}
