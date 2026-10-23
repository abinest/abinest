<script setup lang="ts">
import { ArchiveIcon } from "@lucide/vue";
import { NButton, NFlex, NText } from "naive-ui";
import { ref } from "vue";
import { useI18n } from "vue-i18n";

import DirectoryFooter from "@/components/layout/DirectoryFooter.vue";
import DirectoryTree from "@/components/layout/DirectoryTree.vue";

const emit = defineEmits<{ navigate: [] }>();

const { t } = useI18n();
const showArchived = ref(false);

function onNavigate(): void {
  emit("navigate");
}

function toggleArchived(): void {
  showArchived.value = !showArchived.value;
}
</script>

<template>
  <NFlex class="app-directory" vertical>
    <NText class="app-directory-name" strong>{{ t("common.appName") }}</NText>
    <NFlex class="app-directory-toolbar" align="center" :size="4">
      <NButton
        quaternary
        size="small"
        :type="showArchived ? 'primary' : 'default'"
        :title="showArchived ? t('directory.hideArchived') : t('directory.showArchived')"
        @click="toggleArchived"
      >
        <ArchiveIcon :size="16" />
      </NButton>
    </NFlex>
    <div class="app-directory-tree">
      <DirectoryTree :show-archived="showArchived" @navigate="onNavigate" />
    </div>
    <DirectoryFooter @navigate="onNavigate" />
  </NFlex>
</template>

<style scoped>
.app-directory {
  height: 100%;
}

.app-directory :deep(svg) {
  flex-shrink: 0;
}

.app-directory-name {
  padding: 16px 20px 8px;
}

.app-directory-toolbar {
  padding: 0 4px 4px;
}

.app-directory-tree {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
</style>
