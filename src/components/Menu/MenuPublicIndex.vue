<script setup lang="ts">
import {useBarLanguage} from "@/composables/useBarLanguage";
const {name:localName,text:localText}=useBarLanguage();
import { ref, onUnmounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import BarAssistantClient from "@/api/BarAssistantClient";
import DateFormatter from "@/components/DateFormatter.vue";
import SiteLogo from "@/components/Layout/SiteLogo.vue";
import { unitHandler } from "@/composables/useUnits";
import type { components } from "@/api/api";

type MenuPublic = components["schemas"]["MenuPublic"];

document.body.classList.add("public-body");
onUnmounted(() => {
    document.body.classList.remove("public-body");
});

const route = useRoute();
const router = useRouter();
const host = window.location.host;
const protocol = window.location.protocol;
const menu = ref<MenuPublic>();

async function refreshMenu() {
    try {
        const resp = (await BarAssistantClient.getPublicMenu(route.params.slug.toString()))?.data;
        menu.value = resp;
    } catch (e) {
        router.push("/");
        return;
    }
}

function itemUrl(cocktail: components["schemas"]["MenuPublic"]["categories"][0]["items"][0]) {
    if (menu.value?.bar.is_public && cocktail.type === "cocktail" && cocktail.slug) {
        return `${protocol}//${host}/public/${menu.value.bar.slug}/cocktails/${cocktail.slug}`;
    }
    if (cocktail.public_id) {
        return `${protocol}//${host}/e/cocktail/${cocktail.public_id}/cocktail`;
    }
    return '';
}

refreshMenu();
</script>

<template>
    <div class="public-page">
        <div class="public-page__header">
            <SiteLogo element="div"></SiteLogo>
        </div>
        <div class="public-page-menu" v-if="menu">
            <div class="public-page-menu__bar">
                <img v-if="menu.bar.images && menu.bar.images.length > 0" :src="menu.bar.images[0]" :alt="menu.bar.name" />
                <div class="public-page-menu__bar__info">
                    <h2>{{ menu.bar.name }}</h2>
                    <h4 v-show="menu.bar.subtitle">{{ menu.bar.subtitle }}</h4>
                    <p v-show="menu.bar.description">{{ menu.bar.description }}</p>
                </div>
            </div>
            <p v-if="menu.updated_at" class="public-page-menu__updated">
                {{ $t("public-bar.last-updated") }}: <DateFormatter :date="menu.updated_at" format="long" />
            </p>
            <div v-for="category in menu.categories" :key="category.name" class="public-page-menu__category">
                <h3>{{ category.name }}</h3>
                <div class="public-page-menu__category__cocktails">
                    <div v-for="item in category.items" :key="item.sort" class="public-page-menu__cocktail">
                        <div
                            :class="{
                                'public-page-menu__cocktail__image': item.type === 'cocktail',
                                'public-page-menu__ingredient__image': item.type === 'ingredient',
                            }"
                        >
                            <img v-if="item.image" :src="item.image" alt="" />
                            <img v-else src="/no-cocktail.jpg" alt="" />
                        </div>
                        <div class="public-page-menu__cocktail__info">
                            <h4>{{ localName(item) }}</h4>
                            <p>
                                {{ localText(item,'description') }}
                            </p>
                            <a v-if="itemUrl(item) != ''" :href="itemUrl(item)">{{ $t("public-bar.view-recipe") }}</a>
                        </div>
                        <div v-if="item.price.price > 0" class="public-page-menu__cocktail__price">
                            {{ unitHandler.formatPrice(item.price.price, item.price.currency) }}
                        </div>
                    </div>
                </div>
            </div>
        </div>
        <div class="public-footer">{{ $t('ui.powered') }} <a href="https://barassistant.app">Bar Assistant</a></div>
    </div>
</template>
<style scoped>
.public-page__header {
    padding: var(--gap-size-3);
    margin: var(--gap-size-3) 0;
    background-color: #332d46;
    border-bottom: 1px solid #6b6188;
    box-shadow:
        inset 0px 0.4px 0.5px hsl(var(--shadow-color-dark) / 0.25),
        inset 0px 1.1px 1.2px -0.8px hsl(var(--shadow-color-dark) / 0.25),
        inset 0px 2.6px 2.9px -1.7px hsl(var(--shadow-color-dark) / 0.25),
        inset 0px 6.3px 7.1px -2.5px hsl(var(--shadow-color-dark) / 0.25);
    border-radius: var(--radius-3);
}

.public-page {
    align-items: center;
    justify-content: center;
    flex-direction: column;
    max-width: 1200px;
    width: 100%;
    margin: 0 auto;
    padding: 0 0.5rem;
}

.public-footer {
    padding: 1rem 0;
    font-size: 0.85rem;
    color: var(--clr-gray-300);
}

.public-footer a {
    color: var(--clr-gray-200);
}

.public-page-menu {
    padding: var(--gap-size-3);
    background-color: var(--clr-gray-50);
    border-radius: var(--radius-2);
    display: flex;
    flex-direction: column;
    gap: 1rem;
}

.public-page-menu__bar {
    color: var(--clr-gray-900);
    display: flex;
    flex-direction: row;
    gap: var(--gap-size-3);
    background-color: #fff;
    padding: var(--gap-size-2);
    border-radius: var(--radius-1);
}

.public-page-menu__bar img {
    width: 100%;
    height: 80px;
    flex-basis: 80px;
    flex-shrink: 0;
    border-radius: var(--radius-1);
    object-fit: cover;
}

.public-page-menu__bar h2 {
    font-weight: var(--fw-bold);
    font-family: var(--font-heading);
}

.public-page-menu__bar p {
    color: var(--clr-gray-600);
}

.public-page-menu__updated {
    font-size: 0.85em;
    color: var(--clr-gray-500);
}

.public-page-menu__category h3 {
    font-size: 1.25em;
    color: var(--clr-gray-500);
    font-weight: var(--fw-bold);
    font-family: var(--font-heading);
}

.public-page-menu__category__cocktails {
    display: flex;
    flex-direction: column;
    gap: var(--gap-size-1);
}

@media (max-width: 545px) {
    .public-page-menu__category__cocktails {
        display: grid;
        grid-template-columns: 1fr 1fr;
    }
}

.public-page-menu__cocktail {
    background: #fff;
    display: flex;
    gap: var(--gap-size-3);
    padding: var(--gap-size-2);
    border-radius: var(--radius-1);
    /* color: var(--clr-gray-600); */
    /* box-shadow: var(--shadow-elevation-low-dark); */
}

@media (max-width: 545px) {
    .public-page-menu__cocktail {
        flex-direction: column;
        gap: var(--gap-size-2);
    }
}

.public-page-menu__cocktail__image {
    width: 100%;
    height: 80px;
    flex-basis: 80px;
    flex-shrink: 0;
    border-radius: var(--radius-1);
    overflow: hidden;
}

@media (max-width: 545px) {
    .public-page-menu__cocktail__image {
        flex-basis: auto;
        height: 150px;
    }
}

.public-page-menu__cocktail__image img {
    display: block;
    object-fit: cover;
    width: 100%;
    height: 100%;
}

.public-page-menu__ingredient__image {
    width: 100%;
    height: 80px;
    flex-basis: 80px;
    flex-shrink: 0;
    border-radius: var(--radius-1);
    overflow: hidden;
}

@media (max-width: 545px) {
    .public-page-menu__ingredient__image {
        flex-basis: auto;
        height: 150px;
    }
}

.public-page-menu__ingredient__image img {
    display: block;
    width: auto;
    margin: 0 auto;
    height: 100%;
}

.public-page-menu__cocktail__info {
    margin-right: auto;
}

.public-page-menu__cocktail__info h4 {
    font-size: 1.25rem;
    font-weight: var(--fw-bold);
    font-family: var(--font-heading);
    color: var(--clr-gray-800);
}

@media (max-width: 545px) {
    .public-page-menu__cocktail__info h4 {
        font-size: 1rem;
    }
}

.public-page-menu__cocktail__info p {
    color: var(--clr-gray-500);
}

@media (max-width: 545px) {
    .public-page-menu__cocktail__info p {
        font-size: 0.85rem;
    }
}

.public-page-menu__cocktail__price {
    font-size: 1.5rem;
    color: var(--clr-gray-900);
    font-weight: var(--fw-bold);
}

@media (max-width: 545px) {
    .public-page-menu__cocktail__price {
        margin-top: auto;
        font-size: 1.15rem;
        text-align: right;
    }
}
</style>
