<script setup lang="ts">
import { ref, shallowRef, watch, useId } from "vue";
import { onClickOutside, useDebounceFn } from "@vueuse/core";
import api from "@/api/BarAssistantClient";
import { useBarLanguage } from "@/composables/useBarLanguage";
import type { Formula } from "./core/recipe";

const emit = defineEmits<{ select: [id: number] }>();
const { t, name } = useBarLanguage();
const query = ref("");
const open = ref(false);
const listId = useId();
const root = ref<HTMLElement>();
const choices = shallowRef<Formula[]>([]);
const busy = ref(false);
const error = ref("");
let index = 0;
const active = ref(0);
onClickOutside(root, () => {
    open.value = false;
});
const delayed = useDebounceFn(search, 180);
watch([query, open], ([q, show]) => {
    const seq = ++index;
    choices.value = [];
    active.value = 0;
    error.value = "";
    busy.value = show;
    if (show) {
        if (q.trim()) void delayed(seq);
        else void search(seq);
    }
});
async function search(seq: number) {
    if (seq !== index) return;
    try {
        const q = query.value.trim();
        const result = await api.getCocktails({ per_page: 16, ...(q ? { "filter[name]": q, sort: "relevance" } : { sort: "difficulty" }) });
        if (seq === index) {
            choices.value = result!.data!;
            active.value = 0;
        }
    } catch (e) {
        if (seq === index) error.value = (e as Error).message;
    } finally {
        if (seq === index) busy.value = false;
    }
}
function move(delta: number) {
    if (!open.value) {
        open.value = true;
        return;
    }
    if (!choices.value.length) return;
    active.value = (active.value + delta + choices.value.length) % choices.value.length;
    document.getElementById(listId + "-" + active.value)?.scrollIntoView({ block: "nearest" });
}
function choose(d: Formula | undefined) {
    if (!d) return;
    open.value = false;
    query.value = "";
    emit("select", d.id);
}
</script>
<template>
    <div
        ref="root"
        class="recipe-select"
        @keydown.esc="open = false"
        @focusout="
            (e) => {
                if (!root?.contains(e.relatedTarget as Node)) open = false;
            }
        "
    >
        <input
            v-model="query"
            type="search"
            role="combobox"
            :aria-expanded="open"
            :aria-controls="open ? listId : undefined"
            aria-autocomplete="list"
            :aria-activedescendant="open && choices.length ? listId + '-' + active : undefined"
            :aria-label="t('learn.select')"
            :placeholder="t('learn.choose')"
            autocomplete="off"
            @focus="open = true"
            @click="open = true"
            @input="open = true"
            @keydown.down.prevent="move(1)"
            @keydown.up.prevent="move(-1)"
            @keydown.enter.prevent="choose(choices[active])"
        />
        <div v-if="open" :id="listId" class="recipe-choices" role="listbox" :aria-busy="busy">
            <p v-if="error">{{ error }}</p>
            <p v-else-if="busy">{{ t("learn.loading") }}</p>
            <p v-else-if="!choices.length">{{ t("learn.none") }}</p>
            <button
                v-for="(d, i) in choices"
                v-else
                :key="d.id"
                :id="listId + '-' + i"
                type="button"
                role="option"
                :aria-selected="i === active"
                :class="{ chosen: i === active }"
                @mousedown.prevent
                @click="choose(d)"
                @pointerenter="active = i"
            >
                <span>{{ name(d) }}</span>
                <span class="level">{{ t("learn.d" + d.difficulty) }}</span>
            </button>
        </div>
    </div>
</template>
<style scoped>
.recipe-select {
    position: relative;
    min-width: 14rem;
}
.recipe-select input {
    width: 100%;
}
.recipe-choices {
    position: absolute;
    inset: calc(100% + 5px) 0 auto;
    min-width: min(100%, 17rem);
    max-height: min(50vh, 390px);
    background: var(--paper);
    padding: 0.4rem;
    z-index: 30;
    overflow: auto;
    box-shadow: 0 16px 55px #160c0640;
    border: 1px solid var(--line);
    border-radius: 10px;
}
.recipe-choices > button {
    width: 100%;
    display: flex;
    justify-content: space-between;
    text-align: left;
    align-items: center;
    background: none;
    color: var(--ink);
    border: 0;
    font-size: 0.94rem;
    min-height: 40px;
    padding: 8px 10px;
}
.recipe-choices > button.chosen {
    background: var(--tint);
}
small {
    display: block;
    color: var(--muted);
}
</style>
