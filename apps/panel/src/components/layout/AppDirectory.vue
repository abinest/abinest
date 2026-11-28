<script setup lang="ts">
import { ArchiveIcon } from "@lucide/vue";
import { NButton, NFlex, NIcon, NText } from "naive-ui";
import { ref } from "vue";
import { useI18n } from "vue-i18n";

import DirectoryCallBanner from "@/components/call/DirectoryCallBanner.vue";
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
    <div class="app-directory-masthead">
      <NText class="app-directory-name" strong>{{ t("common.appName") }}</NText>
      <DirectorySearch />
      <NFlex
        class="app-directory-toolbar"
        align="center"
        justify="space-between"
        :size="4"
        :wrap="false"
      >
        <NButton
          quaternary
          circle
          class="app-directory-tool"
          :class="{ 'app-directory-tool--on': showArchived }"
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
    </div>
    <div class="app-directory-tree">
      <DirectoryTree :show-archived="showArchived" @navigate="onNavigate" />
    </div>
    <DirectoryCallBanner @navigate="onNavigate" />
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

.app-directory ::selection {
  background: color-mix(in srgb, var(--primary-color) 28%, transparent);
}

.app-directory-masthead {
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  gap: 12px;
  padding: 16px 16px 12px;
  border-bottom: 1px solid var(--n-border-color);
}

.app-directory-name {
  padding: 2px 2px 0;
  font-size: 14px;
  font-weight: 650;
  letter-spacing: -0.02em;
  line-height: 1.25;
}

.app-directory-toolbar {
  margin-inline: -4px;
  padding: 0;
}

.app-directory-tool--on {
  background-color: color-mix(in srgb, var(--n-text-color) 10%, transparent);
}

@media (max-width: 1023px) {
  .app-directory-masthead {
    padding: 12px 12px 10px;
  }
}

.app-directory-tree {
  flex: 1;
  min-height: 0;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--n-text-color) 28%, transparent) transparent;
}

.app-directory-tree::-webkit-scrollbar {
  width: 10px;
}

.app-directory-tree::-webkit-scrollbar-thumb {
  border: 2px solid transparent;
  border-radius: 8px;
  background: color-mix(in srgb, var(--n-text-color) 28%, transparent);
  background-clip: padding-box;
}
</style>
