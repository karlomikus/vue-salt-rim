<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { useConfirm } from "@/composables/confirm";
import Drawer from "@/components/Drawer.vue";
import OverlayLoader from "@/components/OverlayLoader.vue";
import type { components } from "@/api/api";

type CocktailWorkshop = components["schemas"]["CocktailWorkshop"];

const { t } = useI18n();
const confirm = useConfirm();

defineProps<{
    drafts: CocktailWorkshop[];
    activeId: number | null;
    isLoading: boolean;
}>();

const emit = defineEmits<{
    select: [draft: CocktailWorkshop];
    create: [];
    remove: [draft: CocktailWorkshop];
}>();

const model = defineModel<boolean>({ default: false });

function confirmDelete(draft: CocktailWorkshop) {
    confirm.show(t("workshop.draft-delete-confirm", { name: draft.name }), {
        onResolved: (dialog: { close: () => void }) => {
            dialog.close();
            emit("remove", draft);
        },
    });
}
</script>

<template>
    <Drawer v-model="model" :title="t('workshop.drafts')">
        <OverlayLoader v-if="isLoading" />
        <button type="button" class="button button--dark" style="width: 100%; margin-bottom: 10px" @click="emit('create')">
            {{ t("workshop.new-draft") }}
        </button>
        <p v-if="!isLoading && drafts.length === 0" class="workshop-draft-list__empty">{{ t("workshop.no-drafts") }}</p>
        <div v-for="draft in drafts" :key="draft.id" class="workshop-draft-list__item block-container block-container--padded" :class="{ 'workshop-draft-list__item--active': draft.id === activeId }">
            <a href="#" class="workshop-draft-list__item__link" @click.prevent="emit('select', draft)">
                <strong>{{ draft.name }}</strong>
                <small>{{ (draft.ingredients ?? []).map((ingredient) => ingredient.ingredient?.name).filter(Boolean).join(", ") }}</small>
                <small class="workshop-draft-list__item__meta">
                    {{ draft.iterations_count }} {{ t("workshop.trials") }}
                    <template v-if="draft.promoted_cocktail">
                        &middot;
                        <RouterLink :to="{ name: 'cocktails.show', params: { id: draft.promoted_cocktail.slug } }" @click.stop>{{ t("workshop.promoted-badge") }}</RouterLink>
                    </template>
                </small>
            </a>
            <a href="#" class="workshop-draft-list__item__delete" :aria-label="t('remove')" @click.prevent="confirmDelete(draft)">&times;</a>
        </div>
    </Drawer>
</template>

<style scoped>
.workshop-draft-list__empty {
    color: var(--color-text-muted, #888);
    font-size: 0.9rem;
}

.workshop-draft-list__item {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 10px;
    margin-bottom: 8px;

    &--active {
        outline: 2px solid var(--color-primary, #f0a30a);
    }

    & .workshop-draft-list__item__link {
        flex: 1;
        min-width: 0;
        text-decoration: none;
        color: inherit;

        & small {
            display: block;
            color: var(--color-text-muted, #888);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }
    }

    & .workshop-draft-list__item__delete {
        font-size: 1.2rem;
        line-height: 1;
        color: var(--color-danger, #c0392b);
    }
}
</style>
