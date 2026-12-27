<script setup lang="ts">
import { usePracticeLanguage } from "@/composables/usePracticeLanguage";
import { computed } from "vue";
import { useAppState } from "@/composables/useAppState";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { analyze, fmt, fromRecipe, type Formula } from "@/simulation/core/recipe";
import { tools } from "@/simulation/core/plan";
const props = defineProps<{ drink: Formula }>();
const { academyEnabled } = useAppState();
const { name, t, flavor, tech, itemName, zh, separator } = useBarLanguage();
const { reason: explain, notices } = usePracticeLanguage();
const aliases = computed(() => zh.value ? props.drink.zh?.aliases?.filter((alias) => /\p{Script=Han}/u.test(alias)) : []);
const principal = computed(() => props.drink.ingredients?.find((i) => i.ingredient.catalog_id === props.drink.bases[0])?.ingredient);
const profile = computed(() => props.drink.difficulty_profile);
const equipment = computed(() => props.drink.tools.flatMap((k) => tools.find((tool) => tool.en === k) ?? []));
const practice = computed(() => {
    if (props.drink.practice_water_ml == null || !props.drink.ingredients) return undefined;
    const stock = new Map(props.drink.ingredients.map(({ ingredient }) => [ingredient.id, ingredient]));
    return analyze(fromRecipe(props.drink), props.drink.practice_water_ml, stock);
});
const notes = computed(() => notices(props.drink));
const unverified = computed(() => props.drink.ingredients?.some((i) => i.ingredient.zh?.strength_unverified));
</script>
<template>
    <section class="expand sheet stack profile-overview">
        <div class="spread">
            <div class="row">
                <span class="level">{{ t("learn.d" + drink.difficulty) }}</span>
                <RouterLink v-if="principal" class="minor" :to="{ name: 'ingredients.show', params: { id: principal.slug } }">{{ name(principal) }}</RouterLink>
            </div>
            <div v-if="academyEnabled" class="row">
                <RouterLink class="cta" data-testid="simulate" :to="{ name: 'studio', query: { recipe: drink.id, mode: drink.simulation === 'manual' ? 'challenge' : 'guide' } }"
                    >{{ t("learn.sim") }} →</RouterLink
                >
                <RouterLink class="control" :to="{ name: 'lab', query: { recipe: drink.id } }">{{ t("learn.lab") }}</RouterLink>
            </div>
        </div>
        <p v-if="aliases?.length">{{ t("learn.alias") }} · {{ aliases.join("、") }}</p>
        <dl class="guide-links">
            <template v-if="drink.techniques.length">
                <dt>{{ t("learn.techniques") }}</dt>
                <dd v-if="academyEnabled">
                    <RouterLink v-for="key in drink.techniques" :key="key" :to="{ path: '/academy/technique/' + key, query: { from: drink.catalog_id || undefined } }">{{
                        tech(key)
                    }}</RouterLink>
                </dd>
                <dd v-else>{{ drink.techniques.map(tech).join(separator) }}</dd>
            </template>
            <template v-if="drink.flavors.length">
                <dt>{{ t("learn.flavorGuide") }}</dt>
                <dd>
                    <RouterLink v-for="item in drink.flavors" :key="item" :to="{ name: 'cocktails', query: { 'filter[flavor]': item } }">{{ flavor(item) }}</RouterLink>
                </dd>
            </template>
            <template v-if="drink.glass?.zh || equipment.length">
                <dt>{{ t("learn.equipment") }}</dt>
                <dd v-if="academyEnabled">
                    <RouterLink v-if="drink.glass?.zh?.model" :to="'/academy/gear/' + drink.glass.zh.model">{{ name(drink.glass) }}</RouterLink>
                    <RouterLink v-for="tool in equipment" :key="tool.en" :to="'/academy/gear/' + tool.model">{{ itemName(tool) }}</RouterLink>
                </dd>
                <dd v-else>
                    <span v-if="drink.glass">{{ name(drink.glass) }}</span>
                    <span v-for="tool in equipment" :key="tool.en">{{ itemName(tool) }}</span>
                </dd>
            </template>
        </dl>
        <div v-if="practice" class="callout" data-testid="practice-estimate">
            <strong>{{ t("lab.profile") }}</strong> · {{ fmt(practice.total) }} ml · {{ t("lab.water") }} {{ fmt(practice.water) }} ml · {{ t("lab.abv") }}
            {{ practice.abv === null ? "—" : practice.abv + "%" }}
            <small>{{ t("lab.practiceNote") }}</small>
        </div>
        <details v-if="profile">
            <summary>
                {{ t("learn.basis") }} · {{ t("learn.score", { score: profile.score, version: profile.version }) }} {{ profile.manual ? "· " + t("learn.revised") : "" }}
            </summary>
            <p v-if="profile.insufficient" class="warn">{{ t("learn.limited") }}</p>
            <ul v-if="profile.reasons.length">
                <li v-for="reason in profile.reasons" :key="reason">{{ explain(reason) }}</li>
            </ul>
            <small v-else>{{ t("learn.noPoints") }}</small>
        </details>
        <div v-if="notes.length || unverified || !drink.method || drink.steps_stale" class="callout">
            <p v-if="drink.steps_stale && !notes.includes(t('learn.stepsChanged'))">{{ t("learn.stepsChanged") }}</p>
            <p v-if="!drink.method && !notes.includes(t('learn.noDilution'))">{{ t("learn.noDilution") }}</p>
            <p v-if="unverified">{{ t("learn.unknownStrength") }}</p>
            <p v-for="n in notes" :key="n">{{ n }}</p>
        </div>
        <div v-if="academyEnabled && (drink.parent_cocktail || drink.varieties?.length)" class="row">
            <span class="minor">{{ t("learn.variantCompare") }}</span>
            <RouterLink
                v-for="other in [...(drink.parent_cocktail ? [drink.parent_cocktail] : []), ...(drink.varieties ?? [])]"
                :key="other.id"
                :to="{ name: 'lab', query: { recipe: drink.id, compare: other.id } }"
                >{{ name(other) }} ↗</RouterLink
            >
        </div>
    </section>
</template>
<style scoped>
.profile-overview {
    margin-bottom: 1rem;
}
.guide-links {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    align-items: baseline;
    gap: 0.58rem 1.3rem;
    margin: 0;
}
.guide-links dt {
    color: var(--muted);
    font-size: 0.91rem;
}
.guide-links dd {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.3rem 0.95rem;
}
.guide-links a {
    text-decoration: none;
    font-size: 0.93rem;
}
.guide-links a:hover {
    text-decoration: underline;
}
summary {
    font-size: 0.86rem;
    color: var(--muted);
}
ul {
    padding-left: 1.2rem;
    font-size: 0.9rem;
    margin-top: 0.5rem;
}
@media (max-width: 600px) {
    .guide-links {
        gap: 0.45rem 0.75rem;
    }
    .guide-links dd {
        gap: 0.24rem 0.66rem;
    }
}
</style>
