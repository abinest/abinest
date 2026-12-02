<script setup lang="ts">
import { type UserAvailability } from "@abinest/contracts";
import { CheckIcon, ChevronDownIcon, LoaderCircleIcon } from "@lucide/vue";
import { NCollapseTransition, NText } from "naive-ui";
import { nextTick, ref, useId, useTemplateRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import PresenceDot from "@/components/presence/PresenceDot.vue";
import { useAvailabilityLabel } from "@/composables/useAvailabilityLabel";

const props = defineProps<{
  current: UserAvailability;
  pending: UserAvailability | null;
  error: string | null;
}>();

const emit = defineEmits<{ select: [value: UserAvailability] }>();

const OPTIONS = [
  "AVAILABLE",
  "AWAY",
  "BUSY",
  "DO_NOT_DISTURB",
  "INVISIBLE",
] as const satisfies readonly UserAvailability[];

const { t } = useI18n();
const statusLabel = useAvailabilityLabel();
const expanded = ref(false);
const listId = useId();
const toggle = useTemplateRef<HTMLButtonElement>("toggle");

function onSelect(value: UserAvailability): void {
  if (props.pending !== null) {
    return;
  }
  if (value === props.current) {
    void collapse();
    return;
  }
  emit("select", value);
}

async function collapse(): Promise<void> {
  expanded.value = false;
  await nextTick();
  toggle.value?.focus();
}

watch(
  () => props.current,
  () => {
    if (expanded.value) {
      void collapse();
    }
  },
);
</script>

<template>
  <div class="user-menu-status">
    <button
      ref="toggle"
      type="button"
      class="user-menu-row user-menu-status-toggle"
      :aria-expanded="expanded"
      :aria-controls="listId"
      :aria-label="`${t('presence.status')}: ${statusLabel(current)}`"
      @click="expanded = !expanded"
    >
      <span class="user-menu-glyph"><PresenceDot :status="current" :size="9" /></span>
      <span class="user-menu-row-label">{{ statusLabel(current) }}</span>
      <ChevronDownIcon
        class="user-menu-status-chevron"
        :class="{ 'user-menu-status-chevron--open': expanded }"
        :size="14"
        aria-hidden="true"
      />
    </button>
    <NCollapseTransition :show="expanded">
      <div
        :id="listId"
        class="user-menu-status-list"
        role="group"
        :aria-label="t('presence.status')"
      >
        <button
          v-for="value in OPTIONS"
          :key="value"
          type="button"
          class="user-menu-row user-menu-status-option"
          :aria-pressed="value === current"
          :aria-busy="value === pending || undefined"
          :aria-disabled="pending !== null || undefined"
          @click="onSelect(value)"
        >
          <span class="user-menu-glyph"><PresenceDot :status="value" :size="9" /></span>
          <span class="user-menu-row-label">{{ statusLabel(value) }}</span>
          <LoaderCircleIcon
            v-if="value === pending"
            class="user-menu-spinner"
            :size="14"
            aria-hidden="true"
          />
          <CheckIcon
            v-else-if="value === current"
            class="user-menu-status-check"
            :size="14"
            aria-hidden="true"
          />
        </button>
      </div>
    </NCollapseTransition>
    <NText v-if="error" class="user-menu-error" type="error" role="alert">{{ error }}</NText>
  </div>
</template>

<style scoped>
.user-menu-status {
  border: 1px solid var(--divider-color);
  border-radius: 8px;
}

.user-menu-status-toggle {
  padding-inline: 7px;
  border-radius: 7px;
}

.user-menu-status-chevron {
  flex-shrink: 0;
  color: var(--text-color-3);
  transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1);
}

.user-menu-status-chevron--open {
  transform: rotate(180deg);
}

.user-menu-status-list {
  padding: 3px;
  border-top: 1px solid var(--divider-color);
}

.user-menu-status-option {
  padding-inline: 4px;
}

.user-menu-status-option[aria-pressed="true"] {
  font-weight: 600;
  color: var(--text-color-2);
}

.user-menu-status-option[aria-disabled="true"] {
  cursor: wait;
}

.user-menu-status-check {
  flex-shrink: 0;
  color: var(--primary-color);
}

.user-menu-error {
  display: block;
  padding: 2px 8px 6px;
  font-size: 12px;
  line-height: 1.4;
}

@media (prefers-reduced-motion: reduce) {
  .user-menu-status-chevron {
    transition: none;
  }
}
</style>
