<script setup lang="ts">
import { XIcon } from "@lucide/vue";
import { NButton, NFlex, NIcon, NModal, NText } from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import PersonCard from "@/components/person/PersonCard.vue";
import { usePersonChatAction } from "@/composables/usePersonChatAction";
import { usePersonProfileStore } from "@/stores/person-profile.store";

const { t } = useI18n();
const personProfile = usePersonProfileStore();
const { dialogPerson } = storeToRefs(personProfile);

const writeError = ref<string | null>(null);

const show = computed({
  get: () => dialogPerson.value != null,
  set: (open: boolean) => {
    if (!open) {
      personProfile.closeDialog();
    }
  },
});

const dialogAriaLabel = computed(() => {
  const person = dialogPerson.value;
  if (!person) {
    return t("person.dialogTitle");
  }
  const name = person.name?.trim() ?? "";
  return name.length > 0 ? name : person.email;
});

const {
  showMessage,
  showEditProfile,
  showActions,
  isPending,
  messagePerson,
  editProfile,
} = usePersonChatAction(dialogPerson);

watch(dialogPerson, () => {
  writeError.value = null;
});

function onClose(): void {
  if (isPending.value) {
    return;
  }
  personProfile.closeDialog();
}

async function onEditProfile(): Promise<void> {
  personProfile.closeDialog();
  await editProfile();
}

async function onMessage(): Promise<void> {
  writeError.value = null;
  const error = await messagePerson();
  if (error) {
    writeError.value = error;
    return;
  }
  personProfile.closeDialog();
}
</script>

<template>
  <NModal
    v-model:show="show"
    class="person-profile-dialog"
    preset="card"
    :aria-label="dialogAriaLabel"
    :mask-closable="!isPending"
    :closable="false"
    :close-on-esc="!isPending"
  >
    <div v-if="dialogPerson" class="person-profile-dialog-shell">
      <NButton
        class="person-profile-dialog-close"
        quaternary
        circle
        size="tiny"
        :aria-label="t('common.close')"
        :disabled="isPending"
        @click="onClose"
      >
        <template #icon>
          <NIcon :size="16" :component="XIcon" />
        </template>
      </NButton>
      <NFlex class="person-profile-dialog-body" vertical :size="0">
        <PersonCard :person="dialogPerson" density="full" />
        <NText v-if="writeError" class="person-profile-dialog-error" type="error">
          {{ writeError }}
        </NText>
        <div v-if="showActions" class="person-profile-dialog-actions">
          <NButton
            v-if="showEditProfile"
            class="person-profile-dialog-cta"
            type="primary"
            block
            :disabled="isPending"
            @click="onEditProfile"
          >
            {{ t("person.editProfile") }}
          </NButton>
          <NButton
            v-else-if="showMessage"
            class="person-profile-dialog-cta"
            type="primary"
            block
            :loading="isPending"
            @click="onMessage"
          >
            {{ t("person.message") }}
          </NButton>
        </div>
      </NFlex>
    </div>
  </NModal>
</template>

<style>
.person-profile-dialog {
  width: min(100vw - 32px, 360px);
}

.person-profile-dialog .n-card-header {
  display: none;
}

.person-profile-dialog .n-card__content {
  padding: 20px;
}
</style>

<style scoped>
.person-profile-dialog-shell {
  position: relative;
  min-width: 0;
}

.person-profile-dialog-close {
  position: absolute;
  top: -6px;
  right: -6px;
  z-index: 1;
}

.person-profile-dialog-body {
  min-width: 0;
  padding-right: 20px;
}

.person-profile-dialog-error {
  margin-top: 12px;
}

.person-profile-dialog-actions {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--n-border-color, rgb(224, 224, 230));
}

.person-profile-dialog-cta {
  font-weight: 500;
}
</style>
