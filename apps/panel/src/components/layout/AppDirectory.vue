<script setup lang="ts">
import { ArchiveIcon } from "@lucide/vue";
import { ref } from "vue";
import { useI18n } from "vue-i18n";

import DirectoryCallBanner from "@/components/call/DirectoryCallBanner.vue";
import AppName from "@/components/layout/AppName.vue";
import DirectoryAction from "@/components/layout/directory/DirectoryAction.vue";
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
  <div class="app-directory">
    <div class="app-directory-masthead">
      <div class="app-directory-brand">
        <span class="app-directory-name"><AppName /></span>
        <DirectoryAction
          class="app-directory-archive"
          :icon="ArchiveIcon"
          :label="showArchived ? t('directory.hideArchived') : t('directory.showArchived')"
          :aria-pressed="showArchived"
          @click="toggleArchived"
        />
        <MentionInbox @navigate="onNavigate" />
      </div>
      <DirectorySearch />
    </div>
    <div class="app-directory-tree">
      <DirectoryTree :show-archived="showArchived" @navigate="onNavigate" />
    </div>
    <DirectoryCallBanner @navigate="onNavigate" />
    <DirectoryFooter @navigate="onNavigate" />
  </div>
</template>

<style>
.app-directory,
.directory-tree {
  --dir-row-height: 30px;
  --dir-action-size: 24px;
  --dir-radius: 6px;
}

@media (pointer: coarse) {
  .app-directory,
  .directory-tree {
    --dir-row-height: 40px;
    --dir-action-size: 36px;
  }
}
</style>

<style scoped>
.app-directory {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--card-color);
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
  gap: 8px;
  padding: 10px 8px;
  border-bottom: 1px solid var(--divider-color);
}

.app-directory-brand {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  padding-inline: 8px 3px;
}

.app-directory-name {
  display: flex;
  flex: 1;
  min-width: 0;
  color: var(--text-color-2);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.app-directory-tree {
  flex: 1;
  min-height: 0;
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--text-color-2) 24%, transparent) transparent;
}
</style>
