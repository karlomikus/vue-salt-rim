<script setup lang="ts">
import { ref } from "vue";
import { useI18n } from "vue-i18n";

defineProps<{ label: string; total?: number }>();
const selected = defineModel<string>({ required: true });
const field = ref<HTMLSelectElement>();
const pointer = ref(false);
const { t } = useI18n({ useScope: "global" });

function clear(event: MouseEvent) {
    selected.value = "";
    if (event.detail === 0) field.value!.focus();
}
</script>

<template>
    <div class="filter-select" :class="{ 'is-active': selected }">
        <select
            ref="field"
            v-model="selected"
            :aria-label="label"
            :class="{ pointer }"
            @pointerdown="pointer = true"
            @keydown="pointer = false"
            @blur="pointer = false"
        >
            <option value="">{{ label }} · {{ t("learn.all") }}{{ total ? " · " + total : "" }}</option>
            <slot />
        </select>
        <button v-if="selected" type="button" :aria-label="t('catalogBrowse.clear', { item: label })" @click="clear">
            <span aria-hidden="true">×</span>
        </button>
    </div>
</template>

<style scoped>
.filter-select {
    display: flex;
    align-items: stretch;
    min-width: 0;
    max-width: 100%;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--paper);
    color: var(--ink);
    font-size: 0.92rem;
}
.filter-select.is-active {
    border-color: transparent;
    background: var(--tint);
    color: var(--copper);
    font-weight: 600;
}
body[data-theme="light"] .filter-select.is-active {
    background: #f5ecdd;
}
.filter-select > select,
.filter-select > button {
    color: inherit;
    font: inherit;
    border: 0;
    border-radius: 5px;
    outline: none;
    min-width: 0;
    min-height: 36px;
    background: transparent;
    cursor: pointer;
}
.filter-select > :focus-visible:not(.pointer) {
    box-shadow: inset 0 -2px var(--copper);
}
.filter-select > select {
    flex: 1;
    width: 100%;
    padding: 0.35rem 0.45rem;
    text-overflow: ellipsis;
}
.filter-select option {
    background: var(--paper);
    color: var(--ink);
    font-weight: normal;
}
.filter-select > button {
    flex: none;
    padding: 0;
    width: 2.1rem;
    font-size: 1.25rem;
    font-weight: 400;
    line-height: 1;
}
@media (hover: hover) and (pointer: fine) {
    .filter-select > button:hover {
        background: color-mix(in srgb, var(--copper) 12%, transparent);
    }
}
@media (pointer: coarse) {
    .filter-select > select,
    .filter-select > button {
        min-height: 42px;
    }
    .filter-select > button {
        width: 2.5rem;
    }
}
</style>
