<script setup lang="ts">
import RecipeShelf from "@/components/Knowledge/RecipeShelf.vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
import { useNavigationState } from "@/composables/useAppState";
import type { components } from "@/api/api";
defineProps<{ stats: components["schemas"]["BarTotalStatsResource"] | null }>();
const { t } = useBarLanguage();
const state = useNavigationState();
</script>
<template>
    <header class="expand opening">
        <div class="intro">
            <h1>{{ t("welcome-user", { name: state.user.name }) }}</h1>
            <div class="row">
                <RouterLink class="cta" to="/cocktails">{{ t("learn.browse") }} →</RouterLink>
                <RouterLink v-if="state.academyEnabled" class="control" to="/academy">{{ t("learn.academy") }}</RouterLink>
            </div>
        </div>
        <div v-if="stats" class="inventory tabular">
            <RouterLink to="/cocktails"
                ><b>{{ stats.total_cocktails }}</b
                >{{ t("total.cocktails") }}</RouterLink
            >
            <RouterLink to="/ingredients"
                ><b>{{ stats.total_ingredients }}</b
                >{{ t("total.ingredients") }}</RouterLink
            >
            <RouterLink :to="{ name: 'ingredients', query: { 'filter[bar_shelf]': 'true' } }"
                ><b>{{ stats.total_bar_shelf_ingredients }}</b
                >{{ t("welcome.bottles") }}</RouterLink
            >
            <RouterLink :to="{ name: 'cocktails', query: { 'filter[bar_shelf]': 'true' } }"
                ><b>{{ stats.total_bar_shelf_cocktails }}</b
                >{{ t("bar_shelf.cocktails") }}</RouterLink
            >
            <RouterLink to="/bars"
                ><b>{{ stats.total_bar_members }}</b
                >{{ t("bars.members") }}</RouterLink
            >
        </div>
        <section class="first-pours" v-if="stats?.total_cocktails">
            <div class="block-title">
                <h2>{{ t("learn.beginner") }}</h2>
                <RouterLink :to="{ name: 'cocktails', query: { 'filter[difficulty]': '1' } }">{{ t("welcome.more") }} ↗</RouterLink>
            </div>
            <RecipeShelf :ids="['gin-tonic', 'cuba-libre', 'negroni', 'moscow-mule']" hide-empty />
        </section>
    </header>
</template>
<style scoped>
.opening {
    margin: 0.2rem 0 1.5rem;
}
.intro {
    border-radius: 10px;
    overflow: hidden;
    isolation: isolate;
    background: #23150f;
    display: flex;
    justify-content: center;
    flex-direction: column;
    align-items: flex-start;
    padding: clamp(1.65rem, 3vw, 3.55rem) clamp(1.5rem, 4.5vw, 5.2rem);
}
.intro::before {
    content: "";
    position: absolute;
    inset: 0;
    z-index: -1;
    background:
        linear-gradient(90deg, #1a0f09d9, rgba(23, 13, 8, 0.54) 35%, rgba(11, 8, 6, 0.03) 72%),
        url("/bar-still.webp") 50% 53% / cover no-repeat;
}
.hello {
    font-size: 0.9rem;
    color: #e3c294;
    letter-spacing: 0.08em;
    overflow-wrap: anywhere;
}
.intro h1 {
    color: #fffaf1;
    font-size: clamp(1.8rem, 3vw, 3.3rem);
    margin: 0.5rem 0;
    line-height: 1.38;
}
.intro .row {
    margin-top: 1.55rem;
    gap: 0.75rem;
}
.intro a {
    font-size: 0.96rem;
    min-height: 41px;
    padding-inline: 1rem;
    border-radius: 5px;
}
.intro a.cta {
    background: #ebbd7c;
    border-color: #ebbd7c;
    color: #20160c;
}
.intro a.control {
    color: #fff6e9;
    background: #281b14ae;
    border-color: #ffefd375;
}
.intro a.control:hover {
    background: #48301f;
    color: #ffe1ac;
}
.inventory {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    padding: 1.25rem 0;
    border-bottom: 1px solid var(--line);
    row-gap: 0.68rem;
}
.inventory a {
    flex: auto;
    text-align: center;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.7rem;
    font-size: 0.91rem;
    text-decoration: none;
    color: var(--muted);
    border-right: 1px solid var(--line);
    padding: 0.2rem 0.55rem;
    line-height: 1.45;
}
.inventory a:last-child {
    border-right: 0;
}
.inventory b {
    font: 700 1.7rem/1 var(--font-heading);
    color: var(--ink);
}
.inventory a:hover b,
.inventory a:hover {
    color: var(--copper);
}
.first-pours:has(.library) {
    margin-bottom: 1.45rem;
}
.first-pours:not(:has(.library)) {
    display: none;
}
.first-pours .block-title {
    margin-top: 1.3rem;
}
.first-pours .block-title a {
    font-size: 0.9rem;
    text-decoration: none;
}
.first-pours :deep(.cocktail-recipe-card) {
    min-height: clamp(191px, 15vw, 268px);
}
@media (max-width: 900px) {
    .inventory a {
        font-size: 0.85rem;
        flex-direction: column;
        gap: 0.5rem;
    }
}
@media (max-width: 600px) {
    .intro {
        padding: 1.55rem 1rem;
        min-height: 280px;
        justify-content: flex-end;
    }
    .intro::before {
        background:
            linear-gradient(0deg, #1c100ae8 5%, #2511069e 57%, #23160a15),
            url("/bar-still.webp") 62% 45% / cover no-repeat;
    }
    .intro .row {
        margin-top: 1rem;
        gap: 0.44rem;
    }
    .intro a {
        font-size: 0.82rem;
        padding-inline: 0.52rem;
        min-height: 37px;
    }
    .inventory {
        padding: 0.9rem 0;
        display: grid;
        grid-template-columns: repeat(4, 1fr);
    }
    .inventory a {
        font-size: 0.8rem;
        padding-inline: 0.24rem;
    }
    .inventory a:nth-child(4) {
        border-right: 0;
    }
    .inventory a:last-child {
        display: none;
    }
    .inventory b {
        font-size: 1.32rem;
    }
}
</style>
