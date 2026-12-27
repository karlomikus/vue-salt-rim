<script setup lang="ts">
import { computed } from "vue";
import type { components } from "@/api/api";
import { useAppState } from "@/composables/useAppState";
import { useBarLanguage } from "@/composables/useBarLanguage";
import KnowledgeEditor from "./KnowledgeEditor.vue";
const props = defineProps<{ ingredient: components["schemas"]["Ingredient"] }>();
const emit = defineEmits<{ refresh: [] }>();
const { academyEnabled } = useAppState();
const { zh, t, flavor } = useBarLanguage();
const aliases = computed(() => zh.value ? props.ingredient.zh?.aliases?.filter((alias) => /\p{Script=Han}/u.test(alias)) : []);
</script>
<template>
    <section class="expand sheet stack ingredient-info">
        <div class="spread">
            <h2>{{ t("learn.ingredientPage") }}</h2>
            <RouterLink v-if="academyEnabled" class="cta" :to="{ name: 'lab', query: { ingredient: ingredient.id } }">{{ t("learn.simTry") }} →</RouterLink>
        </div>
        <p v-if="aliases?.length">{{ t("learn.alias") }} · {{ aliases.join("、") }}</p>
        <strong v-if="ingredient.zh?.strength_unverified" class="warn">{{ t("learn.unknownStrength") }}</strong>
        <div v-if="ingredient.zh?.flavor?.length" class="row">
            <RouterLink v-for="word in ingredient.zh.flavor" :key="word" class="tag" :to="{ name: 'cocktails', query: { 'filter[flavor]': word } }">{{ flavor(word) }}</RouterLink>
        </div>
        <template v-if="zh && ingredient.zh">
            <div v-if="ingredient.zh.uses">
                <h4>{{ t("learn.uses") }}</h4>
                <p>{{ ingredient.zh.uses }}</p>
            </div>
            <div v-if="ingredient.zh.storage" class="callout">
                <strong>{{ t("learn.storage") }}</strong>
                <p>{{ ingredient.zh.storage }}</p>
            </div>
        </template>
        <KnowledgeEditor v-if="zh && ingredient.access?.can_edit" :key="ingredient.id" :entity="ingredient" @refresh="emit('refresh')" />
    </section>
</template>
<style scoped>
.ingredient-info {
    margin-bottom: 1rem;
}
.ingredient-info h4 {
    margin-bottom: 0.35rem;
}
</style>
