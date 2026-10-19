<script setup lang="ts">
import { NCard, NFlex, NTag, NText } from "naive-ui";
import { storeToRefs } from "pinia";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

import PageTitle from "@/components/page-title/PageTitle.vue";
import { useAuthStore } from "@/stores/auth.store";

const { t } = useI18n();
const auth = useAuthStore();
const { user } = storeToRefs(auth);

const displayName = computed(() => user.value?.name ?? user.value?.email ?? "");
const roleLabel = computed(() => user.value?.role ?? "");
</script>

<template>
  <NFlex vertical :size="16">
    <PageTitle
      :title="t('dashboard.title')"
      :description="t('dashboard.welcome', { name: displayName })"
    />
    <NCard :title="t('dashboard.accountTitle')">
      <NFlex justify="space-between" align="center">
        <div>
          <NText tag="p">{{ displayName }}</NText>
          <NText depth="3" tag="p">{{ user?.email }}</NText>
        </div>
        <NTag>{{ roleLabel }}</NTag>
      </NFlex>
    </NCard>
  </NFlex>
</template>
