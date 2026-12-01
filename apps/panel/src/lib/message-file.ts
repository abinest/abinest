import {
  ErrorCode,
  fileExtensionOf,
  fileSchema,
  INLINE_MIME_TYPES,
  type File,
  type UploadLimits,
} from "@abinest/contracts";

export type UploadRuleViolation =
  | { rule: "size"; maxByteSize: number }
  | { rule: "type"; allowedExtensions: string[] }
  | { rule: "count"; maxAttachments: number };

const PREVIEW_MIME_TYPES = new Set<string>(INLINE_MIME_TYPES);
const LIMIT_ERROR_CODES = new Set<string>([
  ErrorCode.FILE_TOO_LARGE,
  ErrorCode.FILE_TYPE_NOT_ALLOWED,
  ErrorCode.TOO_MANY_ATTACHMENTS,
]);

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

/** `undefined` leaves the file picker open to every file. */
export function attachmentAccept(limits: UploadLimits | null): string | undefined {
  return limits?.allowedExtensions?.map((extension) => `.${extension}`).join(",");
}

/** Unknown limits block nothing; the API decides. */
export function localFileIssue(
  file: { name: string; size: number },
  limits: UploadLimits | null,
): UploadRuleViolation | null {
  if (!limits) {
    return null;
  }
  const { allowedExtensions, maxByteSize } = limits;
  if (allowedExtensions) {
    const extension = fileExtensionOf(file.name);
    if (extension === null || !allowedExtensions.includes(extension)) {
      return { rule: "type", allowedExtensions };
    }
  }
  return file.size > maxByteSize ? { rule: "size", maxByteSize } : null;
}

export function isUploadLimitError(code: string): boolean {
  return LIMIT_ERROR_CODES.has(code);
}

export function attachmentKindLabel(mimeType: string, name: string): string {
  return KIND_LABEL[mimeType] ?? fileExtensionOf(name)?.toUpperCase() ?? "FILE";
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

export function attachmentMeta(
  file: { name: string; mimeType: string; byteSize: number | null },
  locale: string,
): string {
  const { byteSize } = file;
  const kind = attachmentKindLabel(file.mimeType, file.name);
  if (byteSize == null) {
    return kind;
  }
  return `${kind} · ${formatByteSize(byteSize, locale)}`;
}
