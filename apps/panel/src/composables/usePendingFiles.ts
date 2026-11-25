import { onUnmounted, ref } from "vue";

import { filesApi } from "@/api/files.api";
import { isPreviewImage, localFileIssue } from "@/lib/message-file";
import { createPendingFiles, type PendingFile } from "@/lib/pending-files";
import { normalizeError } from "@/lib/problem-detail";

export type { PendingFile };

export function usePendingFiles() {
  const files = ref<PendingFile[]>([]);
  const errorCode = ref<string | null>(null);
  const rejected = ref(false);

  const queue = createPendingFiles(
    {
      upload: (file, options) => filesApi.upload(file, options),
      remove: (id) => filesApi.remove(id),
      localIssue: localFileIssue,
      previewUrl(file) {
        if (!isPreviewImage(file.type) || typeof URL.createObjectURL !== "function") {
          return null;
        }
        return URL.createObjectURL(file);
      },
      errorCode(error) {
        return normalizeError(error).code;
      },
    },
    (state) => {
      files.value = state.files;
      errorCode.value = state.errorCode;
      rejected.value = state.rejected;
    },
  );

  onUnmounted(() => {
    queue.clear();
  });

  return {
    files,
    errorCode,
    rejected,
    add: queue.add,
    remove: queue.remove,
    clear: queue.clear,
    claimReady: queue.claimReady,
  };
}
