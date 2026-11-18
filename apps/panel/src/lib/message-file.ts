import {
  FILE_ALLOWED_MIME_TYPES,
  FILE_MAX_BYTE_SIZE,
  fileSchema,
  type File,
} from "@abinest/contracts";

const PREVIEW_MIME_TYPES = new Set<string>(["image/jpeg", "image/png", "image/gif", "image/webp"]);

const KIND_LABEL: Record<string, string> = {
  "image/jpeg": "JPEG",
  "image/png": "PNG",
  "image/gif": "GIF",
  "image/webp": "WEBP",
  "application/pdf": "PDF",
  "text/plain": "TXT",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "DOCX",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "XLSX",
};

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

export function attachmentKindLabel(mimeType: string): string {
  return KIND_LABEL[mimeType] ?? "FILE";
}

export function formatByteSize(byteSize: number, locale: string): string {
  const abs = Math.abs(byteSize);
  if (abs < 1024) {
    return new Intl.NumberFormat(locale, {
      style: "unit",
      unit: "byte",
      unitDisplay: "short",
      maximumFractionDigits: 0,
    }).format(byteSize);
  }
  if (abs < 1024 * 1024) {
    const kilobytes = byteSize / 1024;
    return new Intl.NumberFormat(locale, {
      style: "unit",
      unit: "kilobyte",
      unitDisplay: "short",
      maximumFractionDigits: abs < 10 * 1024 ? 1 : 0,
    }).format(kilobytes);
  }
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "megabyte",
    unitDisplay: "short",
    maximumFractionDigits: 1,
  }).format(byteSize / (1024 * 1024));
}

export function attachmentMeta(mimeType: string, byteSize: number | null, locale: string): string {
  const kind = attachmentKindLabel(mimeType);
  if (byteSize == null) {
    return kind;
  }
  return `${kind} · ${formatByteSize(byteSize, locale)}`;
}
