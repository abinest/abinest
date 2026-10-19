<script setup lang="ts">
import { NFlex, NText } from "naive-ui";
import { useI18n } from "vue-i18n";

import AppNav from "@/components/layout/AppNav.vue";
import DirectoryTree from "@/components/layout/DirectoryTree.vue";

const emit = defineEmits<{ navigate: [] }>();

const { t } = useI18n();

function onNavigate(): void {
  emit("navigate");
}
</script>

<template>
  <NFlex class="app-directory" vertical>
    <NText class="app-directory-name" strong>{{ t("common.appName") }}</NText>
    <div class="app-directory-tree">
      <DirectoryTree @navigate="onNavigate" />
    </div>
    <AppNav @navigate="onNavigate" />
  </NFlex>
</template>

<style scoped>
.app-directory {
  height: 100%;
}

.app-directory-name {
  padding: 16px 20px;
}

.app-directory-tree {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
</style>
