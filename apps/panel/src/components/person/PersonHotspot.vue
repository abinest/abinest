<script setup lang="ts">
import { MessageSquareIcon, PencilIcon } from "@lucide/vue";
import { NButton, NIcon, NPopover, NText } from "naive-ui";
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";

import PersonCard from "@/components/person/PersonCard.vue";
import { usePersonChatAction } from "@/composables/usePersonChatAction";
import {
  type PersonIdentity,
  usePersonProfileStore,
} from "@/stores/person-profile.store";

const props = defineProps<{
  person: PersonIdentity;
}>();

const { t } = useI18n();
const personProfile = usePersonProfileStore();
const canHover = ref(false);
const previewOpen = ref(false);
const actionError = ref<string | null>(null);

const personRef = computed(() => props.person);
const {
  showMessage,
  showEditProfile,
  isPending,
  messagePerson,
  editProfile,
} = usePersonChatAction(personRef);

let hoverQuery: MediaQueryList | null = null;

function syncHoverCapability(): void {
  canHover.value = hoverQuery?.matches ?? false;
  if (!canHover.value) {
    previewOpen.value = false;
  }
}

onMounted(() => {
  hoverQuery = window.matchMedia("(hover: hover)");
  syncHoverCapability();
  hoverQuery.addEventListener("change", syncHoverCapability);
});

onUnmounted(() => {
  hoverQuery?.removeEventListener("change", syncHoverCapability);
  hoverQuery = null;
});

const displayName = computed(() => {
  const name = props.person.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return props.person.email;
});

function openDialog(): void {
  previewOpen.value = false;
  actionError.value = null;
  personProfile.openDialog(props.person);
}

function onTriggerClick(event: MouseEvent): void {
  event.preventDefault();
  event.stopPropagation();
  openDialog();
}

function onTriggerKeydown(event: KeyboardEvent): void {
  if (event.key !== "Enter" && event.key !== " ") {
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  openDialog();
}

async function onMessage(event: MouseEvent): Promise<void> {
  event.preventDefault();
  event.stopPropagation();
  actionError.value = null;
  const error = await messagePerson();
  if (error) {
    actionError.value = error;
    return;
  }
  previewOpen.value = false;
}

async function onEditProfile(event: MouseEvent): Promise<void> {
  event.preventDefault();
  event.stopPropagation();
  previewOpen.value = false;
  await editProfile();
}

function onPreviewShow(open: boolean): void {
  previewOpen.value = open;
  if (!open) {
    actionError.value = null;
  }
}
</script>

<template>
  <NPopover
    v-if="canHover"
    v-model:show="previewOpen"
    class="person-hotspot-popover"
    content-class="person-hotspot-popover-content"
    trigger="hover"
    placement="bottom-start"
    :show-arrow="false"
    :delay="180"
    :duration="120"
    to="body"
    @update:show="onPreviewShow"
  >
    <template #trigger>
      <span
        class="person-hotspot"
        role="button"
        tabindex="0"
        :aria-label="displayName"
        @click="onTriggerClick"
        @keydown="onTriggerKeydown"
      >
        <slot />
      </span>
    </template>
    <div class="person-preview">
      <div class="person-preview-row">
        <PersonCard :person="person" density="compact" @activate="openDialog" />
        <NButton
          v-if="showEditProfile"
          class="person-preview-icon"
          quaternary
          circle
          size="small"
          :aria-label="t('person.editProfile')"
          :disabled="isPending"
          @click="onEditProfile"
        >
          <template #icon>
            <NIcon :size="16" :component="PencilIcon" />
          </template>
        </NButton>
        <NButton
          v-else-if="showMessage"
          class="person-preview-icon"
          quaternary
          circle
          size="small"
          :aria-label="t('person.message')"
          :loading="isPending"
          @click="onMessage"
        >
          <template #icon>
            <NIcon :size="16" :component="MessageSquareIcon" />
          </template>
        </NButton>
      </div>
      <NText v-if="actionError" class="person-preview-error" type="error">
        {{ actionError }}
      </NText>
    </div>
  </NPopover>
  <span
    v-else
    class="person-hotspot"
    role="button"
    tabindex="0"
    :aria-label="displayName"
    @click="onTriggerClick"
    @keydown="onTriggerKeydown"
  >
    <slot />
  </span>
</template>

<style scoped>
.person-hotspot {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  margin: 0;
  padding: 0;
  color: inherit;
  font: inherit;
  text-align: inherit;
  cursor: pointer;
  border-radius: 3px;
}

.person-hotspot:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}

.person-preview {
  display: flex;
  flex-direction: column;
  width: 260px;
  min-width: 0;
}

.person-preview-row {
  display: flex;
  gap: 2px;
  align-items: center;
  min-width: 0;
}

.person-preview-row :deep(.person-card) {
  flex: 1 1 auto;
  min-width: 0;
}

.person-preview-icon {
  flex: 0 0 auto;
  margin-right: 4px;
}

.person-preview-error {
  padding: 0 10px 8px;
  font-size: 12px;
  line-height: 1.3;
}
</style>

<style>
.person-hotspot-popover-content {
  padding: 4px !important;
  border-radius: 10px !important;
}
</style>
