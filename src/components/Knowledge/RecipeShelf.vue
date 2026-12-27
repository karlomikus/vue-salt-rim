<script setup lang="ts">
import { thumbnail } from "@/composables/thumbnail";
import { ref, watch, shallowRef } from "vue";
import api from "@/api/BarAssistantClient";
import { useBarLanguage } from "@/composables/useBarLanguage";
import type { Formula } from "@/simulation/core/recipe";
import CocktailRecipeCard from "@/components/CocktailRecipeCard.vue";
const props = withDefaults(
    defineProps<{
        ids?: string[];
        filters?: Record<string, string | number | boolean>;
        limit?: number;
        sort?: string;
        hideEmpty?: boolean;
    }>(),
    { limit: 4, sort: "name" },
);
const emit = defineEmits<{ loaded: [items: Formula[]] }>();
const { t, name } = useBarLanguage();
const rows = shallowRef<Formula[]>([]);
const error = ref("");
const loading = ref(true);
let sequence = 0;
async function load() {
    const ticket = ++sequence;
    error.value = "";
    loading.value = true;
    try {
        const query = Object.fromEntries(Object.entries(props.filters ?? {}).map(([key, value]) => ["filter[" + key + "]", value]));
        if (props.ids?.length) query["filter[catalog_id]"] = props.ids.join(",");
        const data =
            props.ids?.length === 0
                ? []
                : (await api.getCocktails({ ...query, per_page: props.limit, sort: props.sort, include: "images,ingredients.ingredient,glass,method,utensils" }))!.data!;
        if (ticket !== sequence) return;
        const order = new Map(props.ids?.map((id, i) => [id, i]));
        rows.value = props.ids ? data.sort((a, b) => order.get(a.catalog_id!)! - order.get(b.catalog_id!)!) : data;
        emit("loaded", rows.value);
    } catch (e) {
        if (ticket === sequence) error.value = (e as Error).message;
    } finally {
        if (ticket === sequence) loading.value = false;
    }
}
watch(() => JSON.stringify([props.ids, props.filters, props.limit, props.sort]), load, { immediate: true });
</script>
<template>
    <div class="library" v-if="!hideEmpty || rows.length || error || loading" :aria-busy="loading">
        <div v-if="loading && !rows.length" class="shelf" :aria-label="t('learn.loading')" role="status"><div class="preparing" v-for="i in Math.min(limit, 4)" :key="i"></div></div>
        <div v-else-if="error" class="callout" role="alert">
            {{ error }} <button type="button" class="text-btn" @click="load">{{ t("learn.retry") }}</button>
        </div>
        <template v-else-if="rows.length">
            <slot :items="rows">
                <div class="shelf">
                    <RouterLink v-for="d in rows" :key="d.id" :to="{ name: 'cocktails.show', params: { id: d.slug } }" :data-catalog="d.catalog_id">
                        <CocktailRecipeCard
                            :name="name(d)"
                            :difficulty="d.difficulty"
                            :image-url="thumbnail(d.images?.[0])"
                            :ingredients="d.ingredients?.slice(0, 3).map((i) => name(i.ingredient))"
                        />
                    </RouterLink>
                </div>
            </slot>
        </template>
        <slot v-else name="empty"
            ><p class="callout">{{ t("learn.noRecipe") }} {{ ids ? t("learn.official") : "" }}</p></slot
        >
    </div>
</template>
<style scoped>
.library {
    min-width: 0;
}
.shelf {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(219px, 100%), 1fr));
    gap: 1rem;
    align-items: stretch;
}
.shelf > a {
    display: block;
    min-width: 0;
    text-decoration: none;
}
.shelf :deep(.cocktail-recipe-card) {
    height: 100%;
    aspect-ratio: auto;
    min-height: clamp(202px, 18vw, 305px);
}
.preparing {
    height: 218px;
    background: linear-gradient(100deg, var(--tint), var(--line), var(--tint));
    border-radius: 7px;
}
@media (max-width: 680px) {
    .shelf {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.65rem;
    }
    .shelf :deep(.cocktail-recipe-card__content) {
        padding: 0.8rem;
    }
    .shelf :deep(.cocktail-recipe-card__title) {
        font-size: 1rem;
    }
    .shelf :deep(.cocktail-recipe-card__ingredients) {
        font-size: 0.75rem;
    }
}
</style>
