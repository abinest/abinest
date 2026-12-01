import { computed, onUnmounted, ref } from "vue";
import { useI18n } from "vue-i18n";

import { filesApi } from "@/api/files.api";
import { usePublicSettings } from "@/composables/usePublicSettings";
import {
  attachmentAccept,
  formatByteSize,
  isPreviewImage,
  isUploadLimitError,
  localFileIssue,
  type UploadRuleViolation,
} from "@/lib/message-file";
import { createPendingFiles, type PendingFile } from "@/lib/pending-files";
import { normalizeError } from "@/lib/problem-detail";

export type { PendingFile };

export function usePendingFiles() {
  const { t, locale } = useI18n();
  const publicSettings = usePublicSettings();
  const files = ref<PendingFile[]>([]);
  const errorCode = ref<string | null>(null);
  const rejected = ref<UploadRuleViolation | null>(null);
  const claiming = ref(false);

  const queue = createPendingFiles(
    {
      upload: (file, options) => filesApi.upload(file, options),
      remove: (id) => filesApi.remove(id),
      limits: () => publicSettings.uploadLimits.value,
      readLimits: publicSettings.readUploadLimits,
      localIssue: localFileIssue,
      previewUrl(file) {
        if (!isPreviewImage(file.type) || typeof URL.createObjectURL !== "function") {
          return null;
        }
        return URL.createObjectURL(file);
      },
      errorCode(error) {
        const { code } = normalizeError(error);
        if (isUploadLimitError(code)) {
          void publicSettings.refresh();
        }
        return code;
      },
    },
    (state) => {
      files.value = state.files;
      errorCode.value = state.errorCode;
      rejected.value = state.rejected;
      claiming.value = state.claiming;
    },
  );

  onUnmounted(() => {
    queue.clear();
  });

  const accept = computed(() => attachmentAccept(publicSettings.uploadLimits.value));
  const rejectionMessage = computed(() => {
    const broken = rejected.value;
    if (!broken) {
      return null;
    }
    switch (broken.rule) {
      case "size":
        return t("rooms.attachmentTooLarge", {
          size: formatByteSize(broken.maxByteSize, locale.value),
        });
      case "type":
        return t("rooms.attachmentTypeNotAllowed", {
          extensions: broken.allowedExtensions.join(", "),
        });
      case "count":
        return t(
          "rooms.attachmentTooMany",
          { count: broken.maxAttachments },
          broken.maxAttachments,
        );
    }
  });

  return {
    files,
    errorCode,
    claiming,
    accept,
    rejectionMessage,
    add: queue.add,
    remove: queue.remove,
    clear: queue.clear,
    claimReady: queue.claimReady,
  };
}
