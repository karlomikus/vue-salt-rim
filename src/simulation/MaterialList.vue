<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import FilterSelect from "@/components/FilterSelect.vue";
import { bottle, type Material } from "./core/recipe";

const props = defineProps<{ materials: Material[]; selected?: number; featured?: number[]; disabled?: boolean }>();
const emit = defineEmits<{ choose: [material: Material] }>();
const { name, t, categoryName } = useBarLanguage();
const search = ref("");
const limit = ref(40);
const category = ref("");
const categories = computed(() => [...new Set(props.materials.map(categoryName).filter(Boolean))]);
const normalize = (text: string) => text.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const index = computed(() =>
    props.materials.map((material) => ({
        material,
        names: [name(material), material.name, material.zh?.name ?? "", ...(material.zh?.aliases ?? [])].map(normalize),
    })),
);
const matches = computed(() => {
    const needle = normalize(search.value);
    const order = new Map(props.featured?.map((id, n) => [id, n]));
    return index.value
        .flatMap(({ material, names }) => {
            if (category.value && categoryName(material) !== category.value) return [];
            // Prefer exact matches such as Gin over Ginger or a name containing "gin".
            const rank = !needle || names.includes(needle) ? 0 : names.some((s) => s.startsWith(needle)) ? 1 : names.some((s) => s.includes(needle)) ? 2 : -1;
            return rank < 0 ? [] : [{ material, rank, order: order.get(material.id) ?? order.size }];
        })
        .sort((a, b) => a.rank - b.rank || a.order - b.order)
        .map((x) => x.material);
});
watch([category, search], () => {
    limit.value = 40;
});
</script>
<template>
    <div class="material-list">
        <input v-model="search" type="search" :placeholder="t('learn.material')" :aria-label="t('learn.material')" />
        <FilterSelect v-if="categories.length" v-model="category" :label="t('category.title')" :total="materials.length" data-field="category">
            <option v-for="c in categories" :key="c" :value="c">{{ c }}</option>
        </FilterSelect>
        <div class="material-options">
            <p v-if="!matches.length">{{ t("learn.none") }}</p>
            <button
                v-for="m in matches.slice(0, limit)"
                :key="m.id"
                type="button"
                :data-material="m.id"
                :disabled="disabled"
                :aria-pressed="selected === m.id"
                @click="emit('choose', m)"
            >
                <i :style="{ background: bottle(m).color }" :class="m.zh?.vessel"></i>
                <span>{{ name(m) }}</span>
                <small>{{ m.zh?.strength_unverified ? "—" : m.strength + "%" }}</small>
            </button>
            <button v-if="matches.length > limit" type="button" @click="limit += 40">{{ t("learn.more") }} · {{ matches.length - limit }}</button>
        </div>
    </div>
</template>
<style scoped>
.material-list {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    min-height: 0;
}
.material-options {
    min-height: 0;
    overflow: auto;
    scrollbar-width: thin;
    overscroll-behavior: contain;
}
.material-options button {
    display: flex;
    width: 100%;
    text-align: left;
    align-items: center;
    gap: 0.65rem;
    background: none;
    color: var(--ink);
    border: none;
    border-bottom: 1px solid var(--line);
    padding: 0.6rem 0.4rem;
    line-height: 1.45;
    font-size: 0.94rem;
}
.material-options button:enabled:hover,
.material-options button[aria-pressed="true"] {
    background: var(--tint);
}
.material-options button[aria-pressed="true"] {
    box-shadow: inset 3px 0 var(--copper);
}
.material-options span {
    flex: 1;
}
.material-options small {
    display: block;
    color: var(--muted);
    font-size: 0.77rem;
    overflow-wrap: anywhere;
}
.material-options i {
    position: relative;
    display: block;
    width: 14px;
    height: 22px;
    flex: none;
    border: 1px solid #59442c36;
    border-radius: 4px 4px 3px 3px;
    box-shadow:
        inset 5px 0 5px #fff5,
        inset -3px 0 3px #0001;
    margin: 0.4rem 0 0 0.3rem;
}
.material-options i:not(.solid):before {
    content: "";
    position: absolute;
    top: -8px;
    left: 3px;
    width: 6px;
    height: 8px;
    border-radius: 1px;
    background: inherit;
    border-top: 3px solid var(--muted);
}
.material-options i.solid {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    margin-top: 0;
}
</style>
