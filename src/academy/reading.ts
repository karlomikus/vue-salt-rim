import { computed } from "vue";
import chapterData from "./chapters.json";
import profiles from "./classics.json";
import techniques from "@catalog/techniques.json";
import { academyCopy } from "@/locales/content";
import { useStorage } from "@vueuse/core";
import { useAppState } from "@/composables/useAppState";

// Locale files carry only prose. Exercise IDs, answer indices, examples and routes are shared.
export const classics = computed(() => academyCopy.value?.classics ?? profiles);
export type ClassicId = keyof typeof profiles;
export const lessons = computed(() => {
    const copy = academyCopy.value?.techniques;
    if (!copy) return techniques;
    return Object.fromEntries(Object.entries(techniques).map(([id, entry]) =>
        [id, { ...entry, ...copy[id as keyof typeof techniques] }],
    )) as typeof techniques;
});
export const chapters = computed(() => chapterData.map((chapter) => {
    const all = academyCopy.value?.chapters;
    if (!all) return chapter;
    const copy = all[chapter.id as keyof typeof all];
    return {
        ...chapter, ...copy,
        lessons: chapter.lessons.map((lesson, i) => ({ ...lesson, ...copy.lessons[i] })),
    };
}));
export const readings = computed(() => chapters.value.flatMap((chapter, n) =>
    chapter.lessons.map((lesson, i) => ({
        chapter,
        lesson,
        number: n + 1,
        index: i,
        key: chapter.id + "/" + (i + 1),
        href: "/academy/chapter/" + chapter.id + "?lesson=" + (i + 1),
    })),
));
export function useReading() {
    const { user, bar } = useAppState();
    return useStorage<string[]>("academy/" + user.id + "/" + bar.id, []);
}
export type Reading = (typeof readings.value)[number];
