<script setup lang="ts">
import { useI18n } from "vue-i18n";

import SidebarViewFrame from "@/components/layout/directory/SidebarViewFrame.vue";

const { t } = useI18n();
</script>

<template>
  <SidebarViewFrame :title="t('sidebar.views.notifications')" />
</template>
