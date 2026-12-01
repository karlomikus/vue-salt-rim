<script setup lang="ts">
import { ref, computed } from "vue";
import { useI18n } from "vue-i18n";
import EmptyState from "../EmptyState.vue";
import type { TasteDescriptor } from "@/composables/ingredient/useTasteDescriptors";

const { t } = useI18n();

const props = defineProps<{
    options: TasteDescriptor[];
}>();

const model = defineModel<string[]>({ required: true });
const filter = ref("");

const filteredDescriptors = computed<TasteDescriptor[]>(() => {
    const term = filter.value.trim().toLowerCase();
    if (!term) {
        return props.options;
    }

    return props.options.filter((descriptor) => descriptor.name.toLowerCase().includes(term));
});

const groupOrder = ["taste", "family", "flavor", "mouthfeel", "body", "finish", "profile"] as const;

const groupedDescriptors = computed<Array<{ group: string; label: string; descriptors: TasteDescriptor[] }>>(() => {
    const groups = new Map<string, TasteDescriptor[]>();
    for (const descriptor of filteredDescriptors.value) {
        const key = descriptor.group ?? "";
        const existing = groups.get(key);
        if (existing) {
            existing.push(descriptor);
        } else {
            groups.set(key, [descriptor]);
        }
    }

    const sortedKeys = Array.from(groups.keys()).sort((a, b) => {
        const indexA = groupOrder.indexOf(a as (typeof groupOrder)[number]);
        const indexB = groupOrder.indexOf(b as (typeof groupOrder)[number]);
        return (indexA === -1 ? groupOrder.length : indexA) - (indexB === -1 ? groupOrder.length : indexB);
    });

    return sortedKeys.map((group) => ({
        group,
        label: group
            ? t(`ingredient.descriptors-group-${group}`)
            : t("ingredient.descriptors-group-uncategorized"),
        descriptors: groups.get(group) ?? [],
    }));
});

function isSelected(descriptor: TasteDescriptor): boolean {
    return model.value.includes(descriptor.name);
}

function toggleDescriptor(descriptor: TasteDescriptor): void {
    if (isSelected(descriptor)) {
        removeDescriptor(descriptor.name);
        return;
    }

    model.value.push(descriptor.name);
}

function removeDescriptor(name: string): void {
    const index = model.value.indexOf(name);
    if (index !== -1) {
        model.value.splice(index, 1);
    }
}
</script>

<template>
    <!-- <input v-model="filter" class="form-input" type="text" :placeholder="t('filter')" /> -->
    <div class="taste-descriptor-selector">
        <!-- <div class="taste-descriptor-selector__selected">
            <div v-for="name in model" :key="name" class="form-multiselect__selected-option">
                {{ name }}
                <button type="button" class="button selected-option__close" @click="removeDescriptor(name)">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="14" height="14">
                        <path
                            d="M12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12C22 17.5228 17.5228 22 12 22ZM12 10.5858L9.17157 7.75736L7.75736 9.17157L10.5858 12L7.75736 14.8284L9.17157 16.2426L12 13.4142L14.8284 16.2426L16.2426 14.8284L13.4142 12L16.2426 9.17157L14.8284 7.75736L12 10.5858Z"
                        ></path>
                    </svg>
                </button>
            </div>
            <span v-if="model.length === 0" class="taste-descriptor-selector__empty">{{ t("ingredient.descriptors-selected-empty") }}</span>
        </div> -->

        <div class="taste-descriptor-selector__options">
            <div v-for="group in groupedDescriptors" :key="group.group" class="taste-descriptor-selector__group">
                <div class="taste-descriptor-selector__group-label">{{ group.label }}</div>
                <div class="taste-descriptor-selector__group-options">
                    <button
                        v-for="descriptor in group.descriptors"
                        :key="descriptor.id"
                        type="button"
                        class="taste-descriptor-selector__option"
                        :class="{ 'taste-descriptor-selector__option--selected': isSelected(descriptor) }"
                        @click="toggleDescriptor(descriptor)"
                    >
                        {{ descriptor.name }}
                    </button>
                </div>
            </div>
            <EmptyState v-if="filteredDescriptors.length === 0">{{ t("ingredient.descriptors-empty") }}</EmptyState>
        </div>
    </div>
</template>

<style scoped>
.taste-descriptor-selector {
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-2);
    background: #fff;
    border: 2px solid var(--clr-gray-200);
    border-radius: var(--radius-2);
    padding: 0.75rem;
}

.taste-descriptor-selector__selected {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-size-2);
}

.taste-descriptor-selector__empty {
    color: var(--clr-gray-500);
    font-size: 0.85rem;
}

.taste-descriptor-selector__selected .form-multiselect__selected-option {
    background-color: var(--clr-gray-100);
    color: var(--clr-gray-800);
    border-radius: var(--radius-1);
    padding: 0 0.5rem;
    gap: 0.5rem;
    display: flex;
    align-items: center;
    justify-content: center;
}

.dark-theme .taste-descriptor-selector__selected .form-multiselect__selected-option {
    background-color: var(--clr-gray-800);
    color: var(--clr-gray-100);
}

.taste-descriptor-selector__selected .selected-option__close {
    padding: 0;
    margin: 0;
    border: 0;
    background: none;
    color: var(--clr-gray-800);
}

.dark-theme .taste-descriptor-selector__selected .selected-option__close {
    color: var(--clr-gray-100);
}

.taste-descriptor-selector__selected .selected-option__close:hover {
    color: var(--clr-red-600);
}

.taste-descriptor-selector__selected .selected-option__close svg {
    fill: currentColor;
}

.taste-descriptor-selector__options {
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-3);
}

.taste-descriptor-selector__group {
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-1);
}

.taste-descriptor-selector__group-label {
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--clr-gray-500);
}

.taste-descriptor-selector__group-options {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-size-2);
}

.taste-descriptor-selector__option {
    padding: 0.25rem 0.75rem;
    border-radius: var(--radius-1);
    border: 1px solid var(--clr-gray-300);
    background: none;
    color: var(--clr-gray-800);
    cursor: pointer;
}

.taste-descriptor-selector__option:hover {
    border-color: var(--clr-accent-500);
}

.taste-descriptor-selector__option--selected {
    background-color: var(--clr-accent-100);
    color: var(--clr-accent-700);
    border-color: var(--clr-accent-500);
}

.dark-theme .taste-descriptor-selector__option {
    border-color: var(--clr-gray-700);
    color: var(--clr-gray-100);
}

.dark-theme .taste-descriptor-selector__option--selected {
    background-color: var(--clr-accent-800);
    color: var(--clr-accent-300);
}
</style>
