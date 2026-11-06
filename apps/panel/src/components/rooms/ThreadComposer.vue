<script setup lang="ts">
import { createAnnouncementRootSchema as createThreadRootSchema } from "@app/contracts";
import { XIcon } from "@lucide/vue";
import { type FormInst, NButton, NForm, NFormItem, NInput, NText } from "naive-ui";
import { computed, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { z } from "zod";

import { ensureFilesAvailable } from "@/api/files.api";
import AttachmentRail from "@/components/rooms/AttachmentRail.vue";
import MessageEditBanner from "@/components/rooms/MessageEditBanner.vue";
import RichMessageField from "@/components/rooms/RichMessageField.vue";
import { usePendingFiles } from "@/composables/usePendingFiles";
import { useZodFieldRule } from "@/composables/useZodForm";
import { type OutboxFileRef } from "@/lib/outbox-files";

const props = withDefaults(
  defineProps<{
    roomId: string;
    busy?: boolean;
    error?: string | null;
    editingPreview?: string | null;
    mentionLabels?: Readonly<Record<string, string>>;
    dismissible?: boolean;
  }>(),
  {
    busy: false,
    error: null,
    editingPreview: null,
    mentionLabels: () => ({}),
    dismissible: false,
  },
);

const emit = defineEmits<{
  submit: [value: { title: string; body?: string; fileIds: string[]; files: OutboxFileRef[] }];
  cancel: [];
  dismiss: [];
}>();
const title = defineModel<string>("title", { required: true });
const body = defineModel<string>("body", { required: true });

const optionalBodySchema = z.string().trim().max(4000);

const { t } = useI18n();
const formRef = ref<FormInst | null>(null);
const showValidation = ref(false);
const filesAvailable = ref(false);
const pending = usePendingFiles();
const rules = {
  title: useZodFieldRule(createThreadRootSchema.shape.title, "threadTitle"),
  body: useZodFieldRule(optionalBodySchema, "message"),
};

const isEditing = computed(() => props.editingPreview != null);
const attachmentsEnabled = computed(() => filesAvailable.value && !isEditing.value);
const uploading = computed(() => pending.files.value.some((file) => file.uploading));
const readyIds = computed(() =>
  pending.files.value.flatMap((file) => (file.fileId ? [file.fileId] : [])),
);
const canSubmit = computed(() => {
  if (props.busy || uploading.value) {
    return false;
  }
  const trimmedTitle = title.value.trim();
  if (trimmedTitle.length === 0 || trimmedTitle.length > 120 || body.value.trim().length > 4000) {
    return false;
  }
  return true;
});

const validationKey = ref<"message" | "threadTitle">("threadTitle");

const shownError = computed(() => {
  if (pending.rejected.value) {
    return t("rooms.attachmentRejected");
  }
  if (pending.errorCode.value) {
    return t(`errors.${pending.errorCode.value}`);
  }
  if (showValidation.value) {
    return validationKey.value === "message"
      ? t("validation.message")
      : t("validation.threadTitle");
  }
  return props.error;
});

onMounted(() => {
  void ensureFilesAvailable().then((available) => {
    filesAvailable.value = available;
  });
});

watch(
  () => props.roomId,
  () => {
    pending.clear();
    showValidation.value = false;
  },
);

watch([title, body], () => {
  showValidation.value = false;
});

watch(
  () => pending.errorCode.value,
  (code) => {
    if (code === "NOT_FOUND") {
      filesAvailable.value = false;
    }
  },
);

async function onFiles(files: File[]): Promise<void> {
  if (!attachmentsEnabled.value || props.busy) {
    return;
  }
  await pending.add(files);
}

async function onSubmit(): Promise<void> {
  if (props.busy || uploading.value) {
    return;
  }
  body.value = body.value.trim();
  showValidation.value = false;
  const trimmedTitle = title.value.trim();
  if (trimmedTitle.length === 0 || trimmedTitle.length > 120) {
    validationKey.value = "threadTitle";
    showValidation.value = true;
    return;
  }
  if (body.value.length > 4000) {
    validationKey.value = "message";
    showValidation.value = true;
    return;
  }
  try {
    await formRef.value?.validate();
  } catch {
    showValidation.value = true;
    return;
  }

  if (isEditing.value) {
    const parsed = createThreadRootSchema.safeParse({
      title: title.value,
      ...(body.value ? { body: body.value } : {}),
    });
    if (!parsed.success) {
      showValidation.value = true;
      return;
    }
    emit("submit", {
      title: parsed.data.title,
      ...(parsed.data.body ? { body: parsed.data.body } : {}),
      fileIds: [],
      files: [],
    });
    return;
  }

  const parsed = createThreadRootSchema.safeParse({
    title: title.value,
    ...(body.value ? { body: body.value } : {}),
    ...(readyIds.value.length > 0 ? { fileIds: readyIds.value } : {}),
  });
  if (!parsed.success) {
    showValidation.value = true;
    return;
  }

  const claimed = pending.claimReady();
  if (!claimed) {
    return;
  }
  pending.errorCode.value = null;
  pending.rejected.value = false;
  title.value = "";
  body.value = "";
  emit("submit", {
    title: parsed.data.title,
    ...(parsed.data.body ? { body: parsed.data.body } : {}),
    fileIds: parsed.data.fileIds ?? [],
    files: claimed,
  });
}

function onCancel(): void {
  emit("cancel");
}

function onEscape(): void {
  if (props.busy) {
    return;
  }
  if (isEditing.value) {
    onCancel();
    return;
  }
  if (props.dismissible) {
    emit("dismiss");
  }
}
</script>

<template>
  <NForm
    ref="formRef"
    class="thread-composer"
    :model="{ title, body }"
    :rules="rules"
    @submit.prevent="onSubmit"
    @keydown.escape="onEscape"
  >
    <RichMessageField
      v-model="body"
      density="thread"
      :room-id="roomId"
      :disabled="busy"
      :attachments-enabled="attachmentsEnabled"
      :mention-labels="mentionLabels"
      @files="onFiles"
      @escape="onEscape"
    >
      <template v-if="isEditing && editingPreview != null" #context>
        <MessageEditBanner :preview="editingPreview" :disabled="busy" @cancel="onCancel" />
      </template>
      <template #header>
        <div class="thread-composer-title-row">
          <NFormItem
            class="thread-composer-title"
            path="title"
            :show-label="false"
            :show-feedback="false"
          >
            <NInput
              v-model:value="title"
              size="small"
              :bordered="false"
              :disabled="busy"
              :placeholder="t('rooms.title')"
              :aria-label="t('rooms.title')"
            />
          </NFormItem>
          <NButton
            v-if="dismissible"
            class="thread-composer-dismiss"
            quaternary
            circle
            size="tiny"
            :disabled="busy"
            :aria-label="t('common.close')"
            @click="emit('dismiss')"
          >
            <XIcon :size="14" />
          </NButton>
        </div>
      </template>
      <template v-if="!isEditing && pending.files.value.length > 0" #rail>
        <AttachmentRail :files="pending.files.value" @remove="pending.remove" />
      </template>
      <template #actions>
        <NButton
          type="primary"
          size="small"
          attr-type="submit"
          :disabled="!canSubmit"
          :loading="busy"
        >
          {{ isEditing ? t("rooms.saveEdit") : t("rooms.post") }}
        </NButton>
      </template>
    </RichMessageField>
    <NText v-if="shownError" type="error">{{ shownError }}</NText>
  </NForm>
</template>

<style scoped>
.thread-composer {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.thread-composer-title-row {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  padding: 2px 4px;
}

.thread-composer-title {
  flex: 1;
  min-width: 0;
  margin: 0;
}

.thread-composer-title :deep(.n-form-item-blank) {
  width: 100%;
}

.thread-composer-dismiss {
  flex-shrink: 0;
}
</style>
