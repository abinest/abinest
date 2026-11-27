import { type File as UploadedFile } from "@abinest/contracts";

import { API_BASE_URL, http } from "./http";

import { messageFileContentUrl, parseUploadedFile } from "@/lib/message-file";

export function attachmentContentUrl(messageId: string, fileId: string): string {
  return messageFileContentUrl(API_BASE_URL, messageId, fileId);
}

/** Multipart upload. The shared client sends cookies, never an Authorization header. */
export const filesApi = {
  async upload(
    file: File,
    options?: { signal?: AbortSignal; onProgress?: (percent: number) => void },
  ): Promise<UploadedFile> {
    const body = new FormData();
    body.append("file", file);
    const { data } = await http.post<unknown>("/files", body, {
      signal: options?.signal,
      onUploadProgress(event) {
        if (!options?.onProgress || !event.total) {
          return;
        }
        options.onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      },
    });
    return parseUploadedFile(data);
  },
  async remove(id: string): Promise<void> {
    await http.delete(`/files/${encodeURIComponent(id)}`);
  },
};
