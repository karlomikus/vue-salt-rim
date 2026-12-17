// Methods every bar starts with, which the locales translate under `method.<name>`.
// A method a bar adds itself has no translation and is shown by its own name.
const translatableMethods = ["Shake", "Stir", "Build", "Blend", "Muddle", "Layer"];

export function methodName(name: string, t: (key: string) => string): string {
    return translatableMethods.includes(name) ? t("method." + name) : name;
}
