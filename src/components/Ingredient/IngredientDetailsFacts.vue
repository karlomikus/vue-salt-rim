<template>
    <div class="resource-facts">
        <dl>
            <template v-if="canRate && ingredient.id">
                <dt>{{ t("your-rating") }}</dt>
                <dd>
                    <Rating :id="ingredient.id" :rating="ingredient.rating?.user ?? 0" type="ingredient" @rated="onRated"></Rating>
                </dd>
            </template>
            <dt>{{ t("avg-rating") }}</dt>
            <dd>
                <span>{{ ingredient.rating?.average }} ★</span>
                <span v-if="ingredient.rating?.total_votes"> ({{ t("total-votes", { total: ingredient.rating?.total_votes }) }})</span>
            </dd>
            <template v-if="ingredient.taste_descriptors && ingredient.taste_descriptors.length > 0">
                <dt>{{ t("taste-descriptors") }}</dt>
                <dd>
                    <div>
                        <template v-for="(descriptor, index) in ingredient.taste_descriptors" :key="descriptor.id">
                            {{ term(descriptor.name,"taste_descriptors") }}<template v-if="index + 1 !== ingredient.taste_descriptors.length">, </template>
                        </template>
                    </div>
                </dd>
            </template>
            <template v-if="ingredient.strength != null && !ingredient.zh?.strength_unverified">
                <dt>{{ t("ABV") }}</dt>
                <dd>
                    <abbr :title="t('ABV-definition')">{{ ingredient.strength + "%" }}</abbr>
                </dd>
                <dt>{{ t("alcohol-proof") }}</dt>
                <dd>{{ ingredient.strength * 2 }}</dd>
            </template>
            <template v-else>
                <dt>{{ t("ABV") }}</dt>
                <dd>{{ t("learn.unknown") }}</dd>
            </template>
            <template v-if="ingredient.origin">
                <dt>{{ t("origin") }}</dt>
                <dd>
                    <RouterLink :to="{ name: 'ingredients', query: { 'filter[origin]': ingredient.origin } }">{{ term(ingredient.origin,'origins') }}</RouterLink>
                </dd>
            </template>
            <template v-if="ingredient.distillery">
                <dt>{{ t("distillery") }}</dt>
                <dd>
                    <RouterLink :to="{ name: 'ingredients', query: { 'filter[distillery]': ingredient.distillery } }">{{ ingredient.distillery }}</RouterLink>
                </dd>
            </template>
            <template v-if="ingredient.sugar_g_per_ml != null">
                <dt>{{ t("sweetness") }}</dt>
                <dd>{{ ingredient.sugar_g_per_ml }} <small>{{ t("nativeUi.verifyQuantity") }}</small></dd>
            </template>
            <template v-if="ingredient.acidity != null">
                <dt>{{ t("nativeUi.rawAcidity") }}</dt>
                <dd>{{ ingredient.acidity }} <small>{{ t("nativeUi.verifyQuantity") }}</small></dd>
            </template>
        </dl>
    </div>
</template>

<script setup lang="ts">
import { useBarLanguage } from "@/composables/useBarLanguage";
const {term}=useBarLanguage();
import { computed } from "vue";
import type { components } from "@/api/api";
import Rating from "@/components/RatingActions.vue";
import { useI18n } from "vue-i18n";
import AppState from "@/AppState";

type Ingredient = components["schemas"]["Ingredient"];

const { t } = useI18n();
const appState = new AppState();
const props = defineProps<{
    ingredient: Partial<Ingredient>;
}>();

const emit = defineEmits<{
    (e: "rating-changed", rating: number): void;
}>();

const canRate = computed(() => Boolean(appState.bar?.access?.role_id));

function onRated(rating: number) {
    emit("rating-changed", rating);
}
</script>
