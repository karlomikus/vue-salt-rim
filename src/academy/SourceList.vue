<script setup lang="ts">
import { computed } from "vue";
import { useBarLanguage } from "@/composables/useBarLanguage";
defineProps<{ refs: string[] }>();
const { t, zh, tech } = useBarLanguage();
const diffords = "https://www.diffordsguide.com/g/1150/how-to-make-cocktails/";
const fda = "https://www.fda.gov/food/buy-store-serve-safe-food/";
const sources = computed<Record<string, [string, string]>>(() => ({
    catalog: ["Bar Assistant", "https://github.com/bar-assistant/data/tree/5bad994720ebd6815b740d396a40885455ab115e"],
    iba: ["IBA", "https://iba-world.com/cocktails/all-cocktails/"],
    ramos: ["IBA · Ramos Fizz", "https://iba-world.com/iba-cocktail/ramos-fizz/"],
    terminology: [t("practice.termsSource"), "https://rsj.sh.gov.cn/cmsres/aa/aa72a6b88c8248fd8a38551c58eb5c0c/21892203a745548db022d548292c431c.pdf#page=9"],
    equipment: ["Difford’s Guide · " + t("learn.tools"), diffords + "basic-cocktail-equipment"],
    glass: ["Difford’s Guide · " + t("learn.glasses"), diffords + "cocktail-glassware"],
    stir: ["Difford’s Guide · " + tech("stir"), diffords + "how-to-stir-a-cocktail"],
    dryShake: ["Difford’s Guide · " + tech("dryShake"), diffords + "how-to-dry-shake"],
    muddle: ["Difford’s Guide · " + tech("muddle"), diffords + "how-to-muddle"],
    doubleStrain: ["Difford’s Guide · " + tech("doubleStrain"), diffords + "fine-double-straining"],
    copper: ["Iowa ABD", "https://publications.iowa.gov/38061/1/advisory_bulletin_-_use_of_copper_mugs_in_the_serving_of_alcoholic_beverages_-_july_28_2017.pdf"],
    fdaEgg: ["FDA · " + t("practice.eggs"), fda + "what-you-need-know-about-egg-safety"],
    fdaProduce: ["FDA · " + t("practice.produce"), fda + "selecting-and-serving-produce-safely"],
    fdaJuice: ["FDA · " + t("practice.juice"), fda + "what-you-need-know-about-juice-safety"],
    fdaHandling: ["FDA · " + t("practice.food"), fda + "safe-food-handling"],
    who: ["WHO", "https://www.who.int/" + (zh.value ? "zh/" : "") + "news-room/fact-sheets/detail/alcohol/"],
    spirits: ["EUR-Lex · " + t("practice.spirits"), "https://eur-lex.europa.eu/eli/reg/2019/787/oj/eng"],
    tequila: ["CRT · " + t("learn.base.tequila"), "https://www.crt.org.mx/en/our-tequila/"],
    units: ["Bar Assistant · " + t("practice.unitSource"), "https://github.com/karlomikus/bar-assistant/blob/v6.17.1/src/Domain/Common/AmountWithUnits.php"],
}));
</script>
<template>
    <footer class="row sources">
        <small>{{ t("school.moreSources") }}</small>
        <a v-for="id in refs" :key="id" :href="sources[id]![1]" target="_blank" rel="noopener noreferrer">{{ sources[id]![0] }} ↗</a>
    </footer>
</template>
<style scoped>
.sources {
    padding: 1.1rem 0;
    margin-top: 1.1rem;
    border-top: 1px solid var(--line);
    font-size: 0.81rem;
    gap: 1rem;
}
</style>
