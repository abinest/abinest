<script setup lang="ts">
import { PlusIcon } from "@lucide/vue";
import { ref } from "vue";
import { useI18n } from "vue-i18n";

import DirectoryAction from "@/components/layout/directory/DirectoryAction.vue";
import NewChatDialog from "@/components/layout/NewChatDialog.vue";

const emit = defineEmits<{ navigate: [] }>();

const { t } = useI18n();

const open = ref(false);
</script>

<template>
  <DirectoryAction
    class="direct-add-trigger"
    :class="{ 'directory-action--open': open }"
    :icon="PlusIcon"
    :label="t('directory.addDirect')"
    aria-haspopup="dialog"
    @click="open = true"
  />
  <NewChatDialog v-model:show="open" @navigate="emit('navigate')" />
</template>
