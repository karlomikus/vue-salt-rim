import { expect, test } from "vitest";
import { methodName } from "../methodName";

const t = (key: string) => `translated:${key}`;

test("translates a default method", () => {
    expect(methodName("Shake", t)).toBe("translated:method.Shake");
});

test("shows a bar's own method by its name", () => {
    expect(methodName("Throw", t)).toBe("Throw");
});
