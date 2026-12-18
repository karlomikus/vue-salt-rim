<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import SaltRimDialog from "@/components/Dialog/SaltRimDialog.vue";
import { WORKSHOP_TEMPLATES, type WorkshopTemplate } from "@/composables/cocktail/workshopTemplates";

const { t } = useI18n();

const emit = defineEmits<{
    select: [template: WorkshopTemplate];
}>();

const model = defineModel<boolean>({ default: false });

const templatePreviews = computed(() => {
    return WORKSHOP_TEMPLATES.map((template) => {
        const convertible = template.ingredients.filter((ingredient) => ingredient.units === "ml");
        const total = convertible.reduce((sum, ingredient) => sum + ingredient.amount, 0);

        return {
            template: template,
            method: template.method,
            segments: template.ingredients.map((ingredient) => ({
                role: ingredient.role,
                label: `${ingredient.amount} ${ingredient.units}`,
                percentage: total > 0 && ingredient.units === "ml" ? Math.round((ingredient.amount / total) * 100) : null,
            })),
        };
    });
});

function roleLabel(role: string | null): string {
    return role ? t(`workshop.role.${role}`) : t("workshop.role.none");
}
</script>

<template>
    <SaltRimDialog v-model="model">
        <template #trigger>
            <slot name="trigger"></slot>
        </template>
        <template #dialog>
            <div class="dialog-title">{{ t("workshop.templates") }}</div>
            <div class="workshop-templates">
                <div v-for="preview in templatePreviews" :key="preview.template.key" class="workshop-templates__card block-container block-container--padded block-container--hover">
                    <div class="workshop-templates__card__header">
                        <strong>{{ t(preview.template.nameKey) }}</strong>
                        <small>{{ preview.method }}</small>
                    </div>
                    <p class="workshop-templates__card__description">{{ t(preview.template.descriptionKey) }}</p>
                    <div class="workshop-templates__card__bar">
                        <div
                            v-for="(segment, index) in preview.segments.filter((segment) => segment.percentage != null)"
                            :key="segment.role ?? index"
                            class="workshop-templates__card__bar__segment"
                            :style="{ width: (segment.percentage ?? 0) + '%', backgroundColor: `hsl(${index * 55 + 20}, 65%, 55%)` }"
                        ></div>
                    </div>
                    <ul class="workshop-templates__card__ingredients">
                        <li v-for="(segment, index) in preview.segments" :key="segment.role ?? index">
                            <span>{{ roleLabel(segment.role) }}</span>
                            <small>{{ segment.label }}</small>
                        </li>
                    </ul>
                    <button type="button" class="button button--dark" style="width: 100%" @click="emit('select', preview.template); model = false">
                        {{ t("workshop.use-template") }}
                    </button>
                </div>
            </div>
        </template>
    </SaltRimDialog>
</template>

<style scoped>
.workshop-templates {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
}

.workshop-templates__card {
    & .workshop-templates__card__header {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 8px;

        & small {
            color: var(--color-text-muted, #888);
        }
    }

    & .workshop-templates__card__description {
        margin: 4px 0 8px 0;
        font-size: 0.85rem;
        color: var(--color-text-muted, #888);
    }

    & .workshop-templates__card__bar {
        display: flex;
        height: 10px;
        border-radius: 5px;
        overflow: hidden;
        margin-bottom: 8px;
    }

    & .workshop-templates__card__ingredients {
        list-style: none;
        margin: 0 0 10px 0;
        padding: 0;
        font-size: 0.85rem;

        & li {
            display: flex;
            justify-content: space-between;
            padding: 2px 0;

            & small {
                color: var(--color-text-muted, #888);
            }
        }
    }
}
</style>
