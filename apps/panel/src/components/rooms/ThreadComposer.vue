<script setup lang="ts">
import { createAnnouncementRootSchema as createThreadRootSchema } from "@app/contracts";
import { type FormInst, NButton, NFlex, NForm, NFormItem, NInput, NText } from "naive-ui";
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
  }>(),
  { busy: false, error: null, editingPreview: null, mentionLabels: () => ({}) },
);

const emit = defineEmits<{
  submit: [value: { title: string; body?: string }];
  cancel: [];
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
  if (!isEditing.value || props.busy) {
    return;
  }
  onCancel();
}
</script>

<template>
  <NForm
    ref="formRef"
    class="thread-composer"
    :class="{ 'thread-composer--editing': isEditing }"
    :model="{ title, body }"
    :rules="rules"
    @submit.prevent="onSubmit"
    @keydown.escape="onEscape"
  >
    <MessageEditBanner
      v-if="isEditing && editingPreview != null"
      :preview="editingPreview"
      :disabled="busy"
      @cancel="onCancel"
    />
    <NFormItem path="title" :label="t('rooms.title')">
      <NInput v-model:value="title" :disabled="busy" />
    </NFormItem>
    <NFormItem path="body" :label="t('rooms.body')">
      <RichMessageField
        v-model="body"
        density="thread"
        :room-id="roomId"
        :disabled="busy"
        :mention-labels="mentionLabels"
        @escape="onEscape"
      />
    </NFormItem>
    <NText v-if="error" type="error">{{ error }}</NText>
    <NFlex justify="end" :size="8">
      <NButton v-if="isEditing" quaternary :disabled="busy" @click="onCancel">
        {{ t("rooms.cancelEdit") }}
      </NButton>
      <NButton type="primary" attr-type="submit" :loading="busy">
        {{ isEditing ? t("rooms.saveEdit") : t("rooms.post") }}
      </NButton>
    </NFlex>
  </NForm>
</template>

<style scoped>
.thread-composer {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.thread-composer--editing {
  padding: 12px;
}
</style>
