<script setup lang="ts">
import { computed, ref } from "vue";
import { useBarLanguage, bases } from "@/composables/useBarLanguage";
import { tools } from "@/simulation/core/plan";
import type { Technique } from "@/composables/useBarLanguage";
import RecipeFilters from "./RecipeFilters.vue";
import { chapters, lessons as recipes } from "./reading";
import RecipeShelf from "@/components/Knowledge/RecipeShelf.vue";
const { t, gearCopy } = useBarLanguage();
const filters = ref<Record<string, string>>({});
const query = computed(() => Object.fromEntries(Object.entries(filters.value).map(([key, value]) => ["filter[" + key + "]", value])));
const subject = computed(() => Object.entries(filters.value).at(-1));
const lesson = computed(() => {
    if (!subject.value) return null;
    const [type, id] = subject.value;
    if (type === "base") {
        const chapter = chapters.value[1]!;
        const index = id === "mezcal" ? 3 : bases.filter((key) => key !== "mezcal").indexOf(id);
        return { to: "/academy/chapter/spirits?lesson=" + (index + 1), text: chapter.lessons[index]!.text };
    }
    if (type === "tool") {
        const tool = tools.find((o) => o.en === id)!;
        return { to: "/academy/gear/" + tool.model, text: gearCopy(tool.en).usage };
    }
    if (type === "technique") return { to: "/academy/technique/" + id, text: recipes.value[id as Technique].definition };
    if (type === "flavor") {
        const index = [
            ["甜味", "酸味", "果香", "柑橘", "热带水果"],
            ["苦味", "香料", "咖啡", "可可", "烟熏"],
            ["草本香", "花香", "木香", "薄荷"],
            ["奶油质感", "浓郁", "气泡"],
        ].findIndex((list) => list.includes(id));
        if (id === "无酒精") return { to: "/academy/chapter/zero", text: chapters.value[8]!.intro };
        return { to: "/academy/chapter/flavor?lesson=" + (index === -1 ? 6 : index + 1), text: chapters.value[6]!.lessons[index === -1 ? 5 : index]!.text };
    }
    const focus = ["start", "ice", "flavor"][Number(id) - 1]!;
    return { to: "/academy/chapter/" + focus, text: chapters.value.find((c) => c.id === focus)!.goal };
});
</script>
<template>
    <div class="bar-title">
        <h1>{{ t("school.by") }}</h1>
        <RouterLink class="text-btn" :to="{ name: 'cocktails', query }">{{ t("learn.browseMore") }} ↗</RouterLink>
    </div>
    <RecipeFilters v-model="filters" />
    <div v-if="lesson" class="callout">
        {{ lesson.text }} <RouterLink :to="lesson.to">{{ t(subject?.[0] === "tool" ? "school.viewGear" : "school.readMore") }} ↗</RouterLink>
    </div>
    <RecipeShelf :filters="filters" :limit="8" sort="difficulty" />
</template>
<style scoped>
.callout {
    max-width: 78ch;
    margin: 1.3rem 0 1.5rem;
}
</style>
