<script setup lang="ts">
import { createChatMessageSchema } from "@app/contracts";
import { type FormInst, NButton, NForm, NFormItem, NText } from "naive-ui";
import { ref } from "vue";

import RichMessageField from "@/components/rooms/RichMessageField.vue";
import { useZodFieldRule } from "@/composables/useZodForm";

withDefaults(
  defineProps<{
    roomId: string;
    busy: boolean;
    error: string | null;
    submitLabel: string;
    disabled?: boolean;
  }>(),
  { disabled: false },
);

const emit = defineEmits<{ submit: [body: string] }>();

const body = defineModel<string>("body", { required: true });

const formRef = ref<FormInst | null>(null);
const rules = {
  body: useZodFieldRule(createChatMessageSchema.shape.body, "message"),
};

async function onSubmit(): Promise<void> {
  body.value = body.value.trim();
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }

  const parsed = createChatMessageSchema.safeParse({ body: body.value });
  if (!parsed.success) {
    return;
  }

  const next = parsed.data.body;
  body.value = "";
  emit("submit", next);
}
</script>

<template>
  <NForm ref="formRef" :model="{ body }" :rules="rules" @submit.prevent="onSubmit">
    <NText v-if="error" type="error" tag="p">{{ error }}</NText>
    <NFormItem class="message-composer-field" path="body" :show-label="false">
      <div class="message-composer-row">
        <RichMessageField
          v-model="body"
          class="message-composer-input"
          density="compact"
          :room-id="roomId"
          :disabled="disabled"
          @submit="onSubmit"
        />
        <NButton
          class="message-composer-send"
          size="small"
          type="primary"
          attr-type="submit"
          :loading="busy"
          :disabled="busy || disabled"
        >
          {{ submitLabel }}
        </NButton>
      </div>
    </NFormItem>
  </NForm>
</template>

<style scoped>
.message-composer-field {
  margin: 0;
}

.message-composer-field :deep(.n-form-item-blank) {
  width: 100%;
}

.message-composer-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.message-composer-input {
  flex: 1;
  min-width: 0;
}

.message-composer-send {
  flex-shrink: 0;
}
</style>
