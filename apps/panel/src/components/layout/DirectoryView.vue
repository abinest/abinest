<script setup lang="ts">
import { ArchiveIcon } from "@lucide/vue";
import { ref } from "vue";
import { useI18n } from "vue-i18n";

import DirectoryAction from "@/components/layout/directory/DirectoryAction.vue";
import SidebarViewFrame from "@/components/layout/directory/SidebarViewFrame.vue";
import DirectoryTree from "@/components/layout/DirectoryTree.vue";

const emit = defineEmits<{ navigate: [] }>();

const { t } = useI18n();
const showArchived = ref(false);

function toggleArchived(): void {
  showArchived.value = !showArchived.value;
}
</script>

<template>
  <SidebarViewFrame :title="t('sidebar.views.directory')">
    <template #actions>
      <DirectoryAction
        class="directory-view-archive"
        :icon="ArchiveIcon"
        :label="showArchived ? t('directory.hideArchived') : t('directory.showArchived')"
        :aria-pressed="showArchived"
        @click="toggleArchived"
      />
    </template>
    <DirectoryTree :show-archived="showArchived" @navigate="emit('navigate')" />
  </SidebarViewFrame>
</template>
