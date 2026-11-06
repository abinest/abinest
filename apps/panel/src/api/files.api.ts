import { type File as UploadedFile } from "@app/contracts";

import { API_BASE_URL, http } from "./http";

import { messageFileContentUrl, parseUploadedFile } from "@/lib/message-file";
import { normalizeError } from "@/lib/problem-detail";

let filesAvailable: Promise<boolean> | null = null;

/** True when `POST /files` is mounted. A missing route is `NOT_FOUND`. */
export function ensureFilesAvailable(): Promise<boolean> {
  filesAvailable ??= probeFiles();
  return filesAvailable;
}

async function probeFiles(): Promise<boolean> {
  try {
    await http.get("/files/availability-probe");
    return true;
  } catch (error: unknown) {
    return normalizeError(error).code !== "NOT_FOUND";
  }
}

export function attachmentContentUrl(messageId: string, fileId: string): string {
  return messageFileContentUrl(API_BASE_URL, messageId, fileId);
}

/** Multipart upload. The shared client sends cookies, never an Authorization header. */
export const filesApi = {
  async upload(file: File): Promise<UploadedFile> {
    const body = new FormData();
    body.append("file", file);
    const { data } = await http.post<unknown>("/files", body);
    return parseUploadedFile(data);
  },
};
