import { FILE_ALLOWED_MIME_TYPES, FILE_MAX_BYTE_SIZE, fileSchema, type File } from "@app/contracts";

const PREVIEW_MIME_TYPES = new Set<string>(["image/jpeg", "image/png", "image/gif", "image/webp"]);

export function parseUploadedFile(data: unknown): File {
  return fileSchema.parse(data);
}

/** Same-origin content path. Callers must not attach an Authorization header. */
export function messageFileContentUrl(baseUrl: string, messageId: string, fileId: string): string {
  const base = baseUrl.endsWith("/") ? baseUrl.slice(0, -1) : baseUrl;
  return `${base}/messages/${encodeURIComponent(messageId)}/files/${encodeURIComponent(fileId)}/content`;
}

export function isPreviewImage(mimeType: string): boolean {
  return PREVIEW_MIME_TYPES.has(mimeType);
}

export function attachmentAccept(): string {
  return FILE_ALLOWED_MIME_TYPES.join(",");
}

export function localFileIssue(file: { type: string; size: number }): "mime" | "size" | null {
  if (!FILE_ALLOWED_MIME_TYPES.includes(file.type as (typeof FILE_ALLOWED_MIME_TYPES)[number])) {
    return "mime";
  }
  if (file.size > FILE_MAX_BYTE_SIZE) {
    return "size";
  }
  return null;
}
