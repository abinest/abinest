<script setup lang="ts">
import { ArchiveIcon } from "@lucide/vue";
import { NButton, NFlex, NIcon, NText } from "naive-ui";
import { ref } from "vue";
import { useI18n } from "vue-i18n";

import DirectoryFooter from "@/components/layout/DirectoryFooter.vue";
import DirectorySearch from "@/components/layout/DirectorySearch.vue";
import DirectoryTree from "@/components/layout/DirectoryTree.vue";
import MentionInbox from "@/components/layout/MentionInbox.vue";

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
  <NFlex class="app-directory" vertical :size="0">
    <NText class="app-directory-name" strong>{{ t("common.appName") }}</NText>
    <div class="app-directory-search">
      <DirectorySearch />
    </div>
    <NFlex
      class="app-directory-toolbar"
      align="center"
      justify="space-between"
      :size="4"
      :wrap="false"
    >
      <NButton
        quaternary
        :type="showArchived ? 'primary' : 'default'"
        :title="showArchived ? t('directory.hideArchived') : t('directory.showArchived')"
        @click="toggleArchived"
      >
        <template #icon>
          <NIcon>
            <ArchiveIcon />
          </NIcon>
        </template>
      </NButton>
      <MentionInbox @navigate="onNavigate" />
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
  padding: 12px 12px 6px;
}

.app-directory-search {
  padding: 0 12px;
}

.app-directory-toolbar {
  padding: 6px 8px 4px;
}

.app-directory-tree {
  flex: 1;
  min-height: 0;
  overflow: auto;
}
</style>
