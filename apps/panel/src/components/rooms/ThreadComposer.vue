<script setup lang="ts">
import { createAnnouncementRootSchema as createThreadRootSchema } from "@app/contracts";
import { XIcon } from "@lucide/vue";
import { type FormInst, NButton, NForm, NFormItem, NInput, NText } from "naive-ui";
import { computed, ref } from "vue";
import { useI18n } from "vue-i18n";
import { z } from "zod";

import MessageEditBanner from "@/components/rooms/MessageEditBanner.vue";
import RichMessageField from "@/components/rooms/RichMessageField.vue";
import { useZodFieldRule } from "@/composables/useZodForm";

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
  submit: [value: { title: string; body?: string }];
  cancel: [];
  dismiss: [];
}>();
const title = defineModel<string>("title", { required: true });
const body = defineModel<string>("body", { required: true });

const optionalBodySchema = z.string().trim().max(4000);

const { t } = useI18n();
const formRef = ref<FormInst | null>(null);
const rules = {
  title: useZodFieldRule(createThreadRootSchema.shape.title, "threadTitle"),
  body: useZodFieldRule(optionalBodySchema, "message"),
};

const isEditing = computed(() => props.editingPreview != null);
const canSubmit = computed(() => title.value.trim().length > 0);

async function onSubmit(): Promise<void> {
  if (props.busy) {
    return;
  }
  body.value = body.value.trim();
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }

  const parsed = createThreadRootSchema.safeParse({
    title: title.value,
    ...(body.value ? { body: body.value } : {}),
  });
  if (!parsed.success) {
    return;
  }

  const next = parsed.data;
  if (!isEditing.value) {
    title.value = "";
    body.value = "";
  }
  emit("submit", next);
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
      :mention-labels="mentionLabels"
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
    <NText v-if="error" type="error">{{ error }}</NText>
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
