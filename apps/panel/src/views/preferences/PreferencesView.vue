<script setup lang="ts">
import { useQuery } from "@tanstack/vue-query";
import { NButton, NText } from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { preferencesApi } from "@/api/preferences.api";
import { queryKeys } from "@/api/query-keys";
import PageTitle from "@/components/page-title/PageTitle.vue";
import PreferenceFamily from "@/components/preferences/PreferenceFamily.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";

const { t } = useI18n();
const { messageFor } = useErrorMessage();

const preferencesQuery = useQuery({
  queryKey: queryKeys.preferences,
  queryFn: () => preferencesApi.get(),
});

const selected = ref("");

const families = computed(() => {
  const data = preferencesQuery.data.value;
  if (!data) {
    return [];
  }
  const ids = [...new Set(Object.keys(data).map(familyOf))].sort(
    (left, right) => familyRank(left) - familyRank(right),
  );
  return ids.map((id) => ({ id, label: familyLabel(id) }));
});

watch(
  families,
  (next) => {
    if (!next.some((family) => family.id === selected.value)) {
      selected.value = next[0]?.id ?? "";
    }
  },
  { immediate: true },
);

const selectedFamily = computed(() =>
  families.value.find((family) => family.id === selected.value),
);

function familyOf(key: string): string {
  const dot = key.indexOf(".");
  return dot === -1 ? key : key.slice(0, dot);
}

function familyRank(id: string): number {
  if (id === "appearance") {
    return 0;
  }
  if (id === "notifications") {
    return 1;
  }
  return 2;
}

function familyLabel(id: string): string {
  if (id === "appearance") {
    return t("preferences.families.appearance");
  }
  if (id === "notifications") {
    return t("preferences.families.notifications");
  }
  return id;
}

function selectFamily(id: string): void {
  selected.value = id;
}
</script>

<template>
  <div class="preferences">
    <div class="preferences-rail">
      <PageTitle :title="t('preferences.title')" :description="t('preferences.description')" />
      <div class="preferences-families" role="tablist" :aria-label="t('preferences.title')">
        <NButton
          v-for="family in families"
          :key="family.id"
          class="preferences-family"
          :class="{ 'preferences-family--selected': family.id === selected }"
          quaternary
          block
          role="tab"
          :aria-selected="family.id === selected"
          @click="selectFamily(family.id)"
        >
          <span class="preferences-family-copy">
            <span class="preferences-family-name">{{ family.label }}</span>
          </span>
        </NButton>
      </div>
    </div>

    <div class="preferences-work" role="tabpanel" :aria-label="selectedFamily?.label">
      <NText v-if="preferencesQuery.isPending.value">{{ t("common.loading") }}</NText>
      <NText v-else-if="preferencesQuery.isError.value" type="error">
        {{ messageFor(preferencesQuery.error.value) }}
      </NText>
      <PreferenceFamily
        v-else-if="preferencesQuery.data.value && selected"
        :family="selected"
        :preferences="preferencesQuery.data.value"
      />
    </div>
  </div>
</template>

<style scoped>
.preferences {
  display: flex;
  align-items: stretch;
  min-width: 0;
}

.preferences-rail {
  display: flex;
  flex: 0 0 280px;
  flex-direction: column;
  gap: 16px;
  width: 280px;
  padding-right: 16px;
  border-right: 1px solid var(--n-border-color);
}

.preferences-families {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.preferences-family {
  height: auto;
  justify-content: flex-start;
  padding: 12px 14px;
  text-align: start;
  white-space: normal;
}

.preferences-family :deep(.n-button__content) {
  justify-content: flex-start;
  width: 100%;
}

.preferences-family--selected {
  position: relative;
  z-index: 1;
  margin-right: -17px;
  background-color: color-mix(in srgb, var(--primary-color) 16%, transparent);
  transition:
    margin-right 180ms cubic-bezier(0.16, 1, 0.3, 1),
    background-color 180ms cubic-bezier(0.16, 1, 0.3, 1);
}

.preferences-family-copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  min-width: 0;
}

.preferences-family-name {
  font-size: 12px;
  font-weight: 500;
  line-height: 1.3;
}

.preferences-family-value {
  font-size: 1.25rem;
  font-weight: 650;
  letter-spacing: -0.02em;
  line-height: 1.2;
}

.preferences-work {
  flex: 1 1 auto;
  min-width: 0;
  padding: 4px 8px 0 28px;
}

@media (max-width: 720px) {
  .preferences {
    flex-direction: column;
    gap: 20px;
  }

  .preferences-rail {
    flex-basis: auto;
    width: 100%;
    padding-right: 0;
    padding-bottom: 16px;
    border-right: 0;
    border-bottom: 1px solid var(--n-border-color);
  }

  .preferences-family--selected {
    margin-right: 0;
  }

  .preferences-work {
    padding: 0;
  }
}
</style>
