<script setup lang="ts">
import { createChatMessageSchema, type RoomKind } from "@abinest/contracts";
import { type PanelComposerActivation } from "@abinest/plugin-sdk-panel";
import { type FormInst, NButton, NForm, NFormItem, NText } from "naive-ui";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";

import { ensureFilesAvailable } from "@/api/files.api";
import AttachmentRail from "@/components/rooms/AttachmentRail.vue";
import MessageEditBanner from "@/components/rooms/MessageEditBanner.vue";
import { isEmbedTokenId } from "@/components/rooms/messagePluginEmbed";
import MessageQuoteBanner from "@/components/rooms/MessageQuoteBanner.vue";
import RichMessageField, {
  type ComposerActionControl,
} from "@/components/rooms/RichMessageField.vue";
import { usePendingFiles } from "@/composables/usePendingFiles";
import { useZodFieldRule } from "@/composables/useZodForm";
import { type OutboxFileRef } from "@/lib/outbox-files";
import { type ActionEntry, panelSlots } from "@/lib/panel-plugin-registry";

const props = withDefaults(
  defineProps<{
    roomId: string;
    submitLabel: string;
    disabled?: boolean;
    busy?: boolean;
    error?: string | null;
    /** Non-null when the composer is editing an existing message. */
    editingPreview?: string | null;
    /** True when the message being edited already has attachments. */
    editingHasAttachments?: boolean;
    quoteAuthorLabel?: string | null;
    quotePreview?: string | null;
    mentionsEnabled?: boolean;
    commandsEnabled?: boolean;
    mentionLabels?: Readonly<Record<string, string>>;
    /** embedId → kind for chips of the message being edited. */
    embedKinds?: Readonly<Record<string, string>>;
    /** Plugin composer actions show only when the room kind is given; thread replies omit it. */
    roomKind?: RoomKind | null;
  }>(),
  {
    disabled: false,
    busy: false,
    error: null,
    editingPreview: null,
    editingHasAttachments: false,
    quoteAuthorLabel: null,
    quotePreview: null,
    mentionsEnabled: true,
    commandsEnabled: false,
    mentionLabels: () => ({}),
    embedKinds: () => ({}),
    roomKind: null,
  },
);

const emit = defineEmits<{
  submit: [value: { body: string; fileIds: string[]; files: OutboxFileRef[] }];
  cancel: [];
}>();

const body = defineModel<string>("body", { required: true });

const { t } = useI18n();
const formRef = ref<FormInst | null>(null);
const showValidation = ref(false);
const filesAvailable = ref(false);
const pending = usePendingFiles();
const rules = {
  body: useZodFieldRule(createChatMessageSchema.shape.body, "message"),
};

const field = ref<{ insertPluginEmbed(embedId: string): boolean } | null>(null);
// One controller per handler call, so a room switch or unmount can end every plugin UI it started.
const activations = new Set<AbortController>();

const isEditing = computed(() => props.editingPreview != null);
const isQuoting = computed(
  () => !isEditing.value && props.quoteAuthorLabel != null && props.quotePreview != null,
);
const actionEntries = computed<readonly ActionEntry[]>(() => {
  const kind = props.roomKind;
  if (kind == null || isEditing.value) {
    return [];
  }
  return panelSlots
    .composerActions()
    .filter((entry) => (entry.action.roomKinds as readonly string[]).includes(kind));
});

const actionControls = computed<ComposerActionControl[]>(() =>
  actionEntries.value.map((entry) => ({
    key: actionKey(entry),
    label: entry.ctx.t(entry.action.label),
    icon: entry.action.icon,
  })),
);

const attachmentsEnabled = computed(() => filesAvailable.value && !isEditing.value);
const uploading = computed(() => pending.files.value.some((file) => file.uploading));
const hasPendingFiles = computed(() => pending.files.value.length > 0);

const canSubmit = computed(() => {
  if (props.disabled) {
    return false;
  }
  const trimmed = body.value.trim();
  if (trimmed.length > 4000) {
    return false;
  }
  if (isEditing.value) {
    return trimmed.length > 0 || props.editingHasAttachments;
  }
  return trimmed.length > 0 || hasPendingFiles.value;
});

const shownError = computed(() => {
  if (pending.rejected.value) {
    return t("rooms.attachmentRejected");
  }
  if (pending.errorCode.value) {
    return t(`errors.${pending.errorCode.value}`);
  }
  if (showValidation.value) {
    return t("validation.message");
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
    abortActivations();
    pending.clear();
    showValidation.value = false;
  },
);

watch([body, () => pending.files.value.length], () => {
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

function actionKey(entry: ActionEntry): string {
  return `${entry.pluginId}/${entry.action.id}`;
}

function logPluginError(pluginId: string, message: string, error: unknown): void {
  console.error(`[plugin:${pluginId}] ${message}`, error);
}

function abortActivations(): void {
  for (const controller of activations) {
    controller.abort();
  }
  activations.clear();
}

function insertEmbed(pluginId: string, embedId: string, signal: AbortSignal): boolean {
  if (signal.aborted) {
    return false;
  }
  if (!isEmbedTokenId(embedId)) {
    logPluginError(pluginId, "ignored insert with an invalid embed id", embedId);
    return false;
  }
  return field.value?.insertPluginEmbed(embedId) ?? false;
}

function onAction(key: string): void {
  const kind = props.roomKind;
  if (props.disabled || props.busy || (kind !== "CHAT" && kind !== "GROUP")) {
    return;
  }
  const entry = actionEntries.value.find((candidate) => actionKey(candidate) === key);
  if (!entry) {
    return;
  }
  const controller = new AbortController();
  activations.add(controller);
  const activation: PanelComposerActivation = {
    ...entry.ctx,
    roomId: props.roomId,
    roomKind: kind,
    insert: (embedId) => insertEmbed(entry.pluginId, embedId, controller.signal),
    signal: controller.signal,
  };
  try {
    Promise.resolve(entry.action.onActivate(activation)).catch((error: unknown) => {
      logPluginError(entry.pluginId, "action failed", error);
    });
  } catch (error) {
    logPluginError(entry.pluginId, "action failed", error);
  }
}

onBeforeUnmount(abortActivations);

function onFiles(files: File[]): void {
  if (!attachmentsEnabled.value || props.busy || props.disabled || uploading.value) {
    return;
  }
  pending.add(files);
}

async function onSubmit(): Promise<void> {
  if (props.busy || props.disabled || uploading.value) {
    return;
  }
  body.value = body.value.trim();
  showValidation.value = false;
  try {
    await formRef.value?.validate();
  } catch {
    showValidation.value = true;
    return;
  }

  if (isEditing.value) {
    const empty = body.value.length === 0;
    if (empty && !props.editingHasAttachments) {
      showValidation.value = true;
      return;
    }
    if (body.value.length > 4000) {
      showValidation.value = true;
      return;
    }
    emit("submit", { body: body.value, fileIds: [], files: [] });
    return;
  }

  if (body.value.length === 0 && !hasPendingFiles.value) {
    showValidation.value = true;
    return;
  }

  const claimed = await pending.claimReady();
  if (!claimed) {
    return;
  }
  const parsed = createChatMessageSchema.safeParse({
    body: body.value,
    ...(claimed.length > 0 ? { fileIds: claimed.map((file) => file.id) } : {}),
  });
  if (!parsed.success) {
    showValidation.value = true;
    return;
  }
  const fileIds = parsed.data.fileIds ?? [];
  body.value = "";
  emit("submit", { body: parsed.data.body ?? "", fileIds, files: claimed });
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
    <NFormItem
      class="message-composer-field"
      path="body"
      :show-label="false"
      :show-feedback="false"
    >
      <RichMessageField
        ref="field"
        v-model="body"
        density="compact"
        :room-id="roomId"
        :disabled="disabled || busy"
        :attachments-enabled="attachmentsEnabled && !uploading"
        :mentions-enabled="mentionsEnabled"
        :commands-enabled="commandsEnabled && !isEditing"
        :mention-labels="mentionLabels"
        :embed-kinds="embedKinds"
        :actions="actionControls"
        @action="onAction"
        @files="onFiles"
        @submit="onSubmit"
        @escape="onEscape"
      >
        <template v-if="isEditing && editingPreview != null" #context>
          <MessageEditBanner :preview="editingPreview" :disabled="busy" @cancel="onCancel" />
        </template>
        <template
          v-else-if="isQuoting && quoteAuthorLabel != null && quotePreview != null"
          #context
        >
          <MessageQuoteBanner
            :author-label="quoteAuthorLabel"
            :preview="quotePreview"
            :disabled="busy"
            @cancel="onCancel"
          />
        </template>
        <template v-if="!isEditing && pending.files.value.length > 0" #rail>
          <AttachmentRail :files="pending.files.value" @remove="pending.remove" />
        </template>
        <template #actions="{ expanded }">
          <span v-if="!expanded" class="message-composer-hint">
            <NText depth="3">{{ t("rooms.sendHint") }}</NText>
          </span>
          <NButton
            class="message-composer-send"
            size="small"
            type="primary"
            attr-type="submit"
            :disabled="disabled || !canSubmit"
            :loading="busy || uploading"
          >
            {{ submitLabel }}
          </NButton>
        </template>
      </RichMessageField>
    </NFormItem>
    <NText v-if="shownError" type="error">{{ shownError }}</NText>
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

.message-composer-hint {
  font-size: 12px;
  line-height: 1.3;
  white-space: nowrap;
}

.message-composer-send {
  flex-shrink: 0;
}
</style>
