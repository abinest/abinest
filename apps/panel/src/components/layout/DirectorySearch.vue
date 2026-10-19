<script setup lang="ts">
import { NInput } from "naive-ui";
import { ref } from "vue";
import { useI18n } from "vue-i18n";

const { t } = useI18n();

// Local only. Typing must not filter, navigate, or send a request.
const text = ref("");
</script>

<template>
  <NInput v-model:value="text" class="directory-search" :placeholder="t('nav.search')" clearable />
</template>

<style scoped>
.directory-search {
  max-width: 420px;
}
</style>
