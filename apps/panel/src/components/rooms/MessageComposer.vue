<script setup lang="ts">
import { createChatMessageSchema } from "@app/contracts";
import { type FormInst, NButton, NFlex, NForm, NFormItem, NInput, NText } from "naive-ui";
import { ref } from "vue";
import { useI18n } from "vue-i18n";

import { useZodFieldRule } from "@/composables/useZodForm";

withDefaults(
  defineProps<{
    busy: boolean;
    error: string | null;
    submitLabel: string;
    disabled?: boolean;
  }>(),
  { disabled: false },
);

const emit = defineEmits<{ submit: [body: string] }>();

const body = defineModel<string>("body", { required: true });

const { t } = useI18n();
const formRef = ref<FormInst | null>(null);
const rules = {
  body: useZodFieldRule(createChatMessageSchema.shape.body, "message"),
};

async function onSubmit(): Promise<void> {
  try {
    await formRef.value?.validate();
  } catch {
    return;
  }

  const parsed = createChatMessageSchema.safeParse({ body: body.value });
  if (!parsed.success) {
    return;
  }

  emit("submit", parsed.data.body);
}
</script>

<template>
  <NForm ref="formRef" :model="{ body }" :rules="rules" @submit.prevent="onSubmit">
    <NText v-if="error" type="error" tag="p">{{ error }}</NText>
    <NFlex align="center" :wrap="false">
      <NFormItem
        class="message-composer-field"
        path="body"
        :show-label="false"
        :show-feedback="false"
      >
        <NInput
          v-model:value="body"
          type="textarea"
          :disabled="disabled"
          :placeholder="t('rooms.body')"
          :autosize="{ minRows: 1, maxRows: 4 }"
        />
      </NFormItem>
      <NButton type="primary" attr-type="submit" :loading="busy" :disabled="busy || disabled">
        {{ submitLabel }}
      </NButton>
    </NFlex>
  </NForm>
</template>

<style scoped>
.message-composer-field {
  flex: 1;
  margin: 0;
}
</style>
