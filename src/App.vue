<script setup lang="ts">
import UpdateNotice from "./components/UpdateNotice.vue";
import ConfirmDialog from "./components/Dialog/ConfirmDialog.vue";
import { RouterView } from "vue-router";
</script>

<template>
    <UpdateNotice />
    <ConfirmDialog />
    <RouterView />
</template>
