<script setup lang="ts">
import { createAnnouncementRootSchema as createThreadRootSchema } from "@app/contracts";
import { type FormInst, NButton, NFlex, NForm, NFormItem, NInput } from "naive-ui";
import { ref } from "vue";
import { useI18n } from "vue-i18n";
import { z } from "zod";

import RichMessageField from "@/components/rooms/RichMessageField.vue";
import { useZodFieldRule } from "@/composables/useZodForm";

defineProps<{
  roomId: string;
}>();

const emit = defineEmits<{
  submit: [value: { title: string; body?: string }];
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

async function onSubmit(): Promise<void> {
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
  title.value = "";
  body.value = "";
  emit("submit", next);
}
</script>

<template>
  <NForm ref="formRef" :model="{ title, body }" :rules="rules" @submit.prevent="onSubmit">
    <NFormItem path="title" :label="t('rooms.title')">
      <NInput v-model:value="title" />
    </NFormItem>
    <NFormItem path="body" :label="t('rooms.body')">
      <RichMessageField v-model="body" density="thread" :room-id="roomId" />
    </NFormItem>
    <NFlex justify="end">
      <NButton type="primary" attr-type="submit">
        {{ t("rooms.post") }}
      </NButton>
    </NFlex>
  </NForm>
</template>
