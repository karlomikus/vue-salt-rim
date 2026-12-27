<script setup lang="ts">
import IconClose from "./Icons/IconClose.vue";

const emit = defineEmits(["closed"]);
defineProps<{ label?: string }>();
</script>

<template>
    <div class="close-button-container">
        <button class="button button--close" type="button" :aria-label="label ?? $t('close')" @click.prevent="emit('closed')">
            <IconClose></IconClose>
        </button>
    </div>
</template>
