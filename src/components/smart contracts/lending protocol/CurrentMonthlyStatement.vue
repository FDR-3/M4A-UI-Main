<template>
    <h4 class="nMediumSmallMarginTop">Current Monthly Statement</h4>
    <p class="nMediumLargeMarginTop">{{ anchorPrograms.currentStatementMonthName + ", " + anchorPrograms.currentStatementYear }}</p>
</template>

<script setup lang="ts">
    import { anchorPrograms } from '/src/assets/globalStates/AnchorPrograms.vue'
</script>