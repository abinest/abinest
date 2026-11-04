<script setup lang="ts">
import { createChatMessageSchema } from "@app/contracts";
import { type FormInst, NButton, NForm, NFormItem, NText } from "naive-ui";
import { computed, ref } from "vue";

import MessageEditBanner from "@/components/rooms/MessageEditBanner.vue";
import MessageQuoteBanner from "@/components/rooms/MessageQuoteBanner.vue";
import RichMessageField from "@/components/rooms/RichMessageField.vue";
import { useZodFieldRule } from "@/composables/useZodForm";

const props = withDefaults(
  defineProps<{
    roomId: string;
    submitLabel: string;
    disabled?: boolean;
    busy?: boolean;
    error?: string | null;
    /** Non-null when the composer is editing an existing message. */
    editingPreview?: string | null;
    quoteAuthorLabel?: string | null;
    quotePreview?: string | null;
    mentionsEnabled?: boolean;
    mentionLabels?: Readonly<Record<string, string>>;
  }>(),
  {
    disabled: false,
    busy: false,
    error: null,
    editingPreview: null,
    quoteAuthorLabel: null,
    quotePreview: null,
    mentionsEnabled: true,
    mentionLabels: () => ({}),
  },
);

const emit = defineEmits<{ submit: [body: string]; cancel: [] }>();

const body = defineModel<string>("body", { required: true });

const formRef = ref<FormInst | null>(null);
const rules = {
  body: useZodFieldRule(createChatMessageSchema.shape.body, "message"),
};

const isEditing = computed(() => props.editingPreview != null);
const isQuoting = computed(
  () => !isEditing.value && props.quoteAuthorLabel != null && props.quotePreview != null,
);

async function onSubmit(): Promise<void> {
  if (props.busy || props.disabled) {
    return;
  }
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
  if (!isEditing.value) {
    body.value = "";
  }
  emit("submit", next);
}

function onCancel(): void {
  emit("cancel");
}

function onEscape(): void {
  if ((!isEditing.value && !isQuoting.value) || props.busy || props.disabled) {
    return;
  }
  onCancel();
}
</script>

<template>
  <NForm
    ref="formRef"
    class="message-composer"
    :model="{ body }"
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
    <MessageQuoteBanner
      v-else-if="isQuoting && quoteAuthorLabel != null && quotePreview != null"
      :author-label="quoteAuthorLabel"
      :preview="quotePreview"
      :disabled="busy"
      @cancel="onCancel"
    />
    <NFormItem
      class="message-composer-field"
      path="body"
      :show-label="false"
      :show-feedback="false"
    >
      <div class="message-composer-row">
        <RichMessageField
          v-model="body"
          class="message-composer-input"
          density="compact"
          :room-id="roomId"
          :disabled="disabled || busy"
          :mentions-enabled="mentionsEnabled"
          :mention-labels="mentionLabels"
          @submit="onSubmit"
          @escape="onEscape"
        />
        <NButton
          class="message-composer-send"
          size="small"
          type="primary"
          attr-type="submit"
          :disabled="disabled"
          :loading="busy"
        >
          {{ submitLabel }}
        </NButton>
      </div>
    </NFormItem>
    <NText v-if="error" type="error">{{ error }}</NText>
  </NForm>
</template>

<style scoped>
.message-composer {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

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
