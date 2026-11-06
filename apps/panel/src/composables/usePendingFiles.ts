import { ref } from "vue";

import { filesApi } from "@/api/files.api";
import { isPreviewImage, localFileIssue } from "@/lib/message-file";
import { type OutboxFileRef } from "@/lib/outbox-files";
import { normalizeError } from "@/lib/problem-detail";

export interface PendingFile {
  clientKey: string;
  originalName: string;
  mimeType: string;
  previewUrl: string | null;
  fileId: string | null;
  uploading: boolean;
}

export function usePendingFiles() {
  const files = ref<PendingFile[]>([]);
  const errorCode = ref<string | null>(null);
  const rejected = ref(false);

  function revoke(url: string | null): void {
    if (url) {
      URL.revokeObjectURL(url);
    }
  }

  function remove(clientKey: string): void {
    const current = files.value.find((file) => file.clientKey === clientKey);
    revoke(current?.previewUrl ?? null);
    files.value = files.value.filter((file) => file.clientKey !== clientKey);
  }

  function clear(): void {
    for (const file of files.value) {
      revoke(file.previewUrl);
    }
    files.value = [];
    errorCode.value = null;
    rejected.value = false;
  }

  async function add(incoming: File[]): Promise<void> {
    rejected.value = false;
    errorCode.value = null;
    for (const file of incoming) {
      if (localFileIssue(file)) {
        rejected.value = true;
        continue;
      }
      const clientKey = crypto.randomUUID();
      const previewUrl = isPreviewImage(file.type) ? URL.createObjectURL(file) : null;
      files.value = [
        ...files.value,
        {
          clientKey,
          originalName: file.name,
          mimeType: file.type,
          previewUrl,
          fileId: null,
          uploading: true,
        },
      ];
      try {
        const uploaded = await filesApi.upload(file);
        const stillThere = files.value.some((row) => row.clientKey === clientKey);
        if (!stillThere) {
          continue;
        }
        files.value = files.value.map((row) =>
          row.clientKey === clientKey
            ? {
                ...row,
                fileId: uploaded.id,
                uploading: false,
                originalName: uploaded.originalName,
                mimeType: uploaded.mimeType,
              }
            : row,
        );
      } catch (error: unknown) {
        const current = files.value.find((row) => row.clientKey === clientKey);
        revoke(current?.previewUrl ?? previewUrl);
        files.value = files.value.filter((row) => row.clientKey !== clientKey);
        errorCode.value = normalizeError(error).code;
      }
    }
  }

  /** Hands claimed files to the outbox and clears the rail. Preview URLs stay alive. */
  function claimReady(): OutboxFileRef[] | null {
    if (files.value.length === 0) {
      return [];
    }
    if (files.value.some((file) => file.uploading || !file.fileId)) {
      return null;
    }
    const claimed = files.value.map((file) => ({
      id: file.fileId ?? "",
      originalName: file.originalName,
      mimeType: file.mimeType,
      previewUrl: file.previewUrl,
    }));
    files.value = [];
    return claimed;
  }

  return { files, errorCode, rejected, add, remove, clear, claimReady };
}
