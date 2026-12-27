<script setup lang="ts">
import { ref } from "vue";
import { useEventListener } from "@vueuse/core";
const emit = defineEmits<{ start: []; stop: [] }>();
const held = ref(false);
function press(event: PointerEvent | KeyboardEvent) {
    if (held.value) return;
    if (event instanceof PointerEvent) {
        if (event.button !== 0) return;
        (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    }
    held.value = true;
    emit("start");
}
function end() {
    if (!held.value) return;
    held.value = false;
    emit("stop");
}
useEventListener(window, "blur", end);
</script>
<template>
    <button
        type="button"
        class="control hold"
        :aria-pressed="held"
        @pointerdown="press"
        @pointerup="end"
        @lostpointercapture="end"
        @pointercancel="end"
        @keydown.space.prevent="press"
        @keyup.space.prevent="end"
        @keydown.enter.prevent="press"
        @keyup.enter.prevent="end"
        @blur="end"
        @contextmenu.prevent
    >
        <slot />
    </button>
</template>
<style scoped>
button.hold {
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
}
button.hold:before {
    content: "";
    width: 9px;
    height: 9px;
    background: var(--copper);
    border-radius: 50%;
    box-shadow: 0 0 0 3px var(--tint);
    margin-right: 0.25rem;
}
</style>
