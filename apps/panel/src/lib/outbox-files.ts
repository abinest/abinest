export interface OutboxFileRef {
  id: string;
  originalName: string;
  mimeType: string;
  byteSize: number | null;
  previewUrl: string | null;
}

export function toOutboxFileRef(file: {
  id: string;
  originalName: string;
  mimeType: string;
  byteSize?: number | null;
  previewUrl?: string | null;
}): OutboxFileRef {
  return {
    id: file.id,
    originalName: file.originalName,
    mimeType: file.mimeType,
    byteSize:
      typeof file.byteSize === "number" && Number.isFinite(file.byteSize) ? file.byteSize : null,
    previewUrl: file.previewUrl ?? null,
  };
}

export function sameFileIds(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

export function persistedOutboxFiles(files: readonly OutboxFileRef[]): OutboxFileRef[] {
  return files.map((file) => ({
    id: file.id,
    originalName: file.originalName,
    mimeType: file.mimeType,
    byteSize: file.byteSize,
    previewUrl: null,
  }));
}

export function parseOutboxFileIds(value: unknown): string[] | null {
  if (!Array.isArray(value)) {
    return [];
  }
  const ids: string[] = [];
  for (const id of value) {
    if (typeof id !== "string" || id.length === 0) {
      return null;
    }
    ids.push(id);
  }
  return ids;
}

export function parseOutboxFiles(value: unknown): OutboxFileRef[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const files: OutboxFileRef[] = [];
  for (const row of value) {
    if (!row || typeof row !== "object") {
      continue;
    }
    const file = row as Record<string, unknown>;
    if (
      typeof file.id !== "string" ||
      typeof file.originalName !== "string" ||
      typeof file.mimeType !== "string"
    ) {
      continue;
    }
    files.push(
      toOutboxFileRef({
        id: file.id,
        originalName: file.originalName,
        mimeType: file.mimeType,
        byteSize: typeof file.byteSize === "number" ? file.byteSize : null,
      }),
    );
  }
  return files;
}

export function chatCreatePayload(item: {
  body: string;
  parentId: string | null;
  fileIds: readonly string[];
}): { body: string; parentId?: string; fileIds?: string[] } {
  return {
    body: item.body,
    ...(item.parentId ? { parentId: item.parentId } : {}),
    ...(item.fileIds.length > 0 ? { fileIds: [...item.fileIds] } : {}),
  };
}

export function replyCreatePayload(item: {
  threadId: string | null;
  body: string;
  fileIds: readonly string[];
}): { parentId: string; body: string; fileIds?: string[] } {
  return {
    parentId: item.threadId ?? "",
    body: item.body,
    ...(item.fileIds.length > 0 ? { fileIds: [...item.fileIds] } : {}),
  };
}

export function threadCreatePayload(item: {
  title: string | null;
  body: string;
  fileIds: readonly string[];
}): { title: string; body?: string; fileIds?: string[] } {
  return {
    title: item.title ?? "",
    ...(item.body.length > 0 ? { body: item.body } : {}),
    ...(item.fileIds.length > 0 ? { fileIds: [...item.fileIds] } : {}),
  };
}

/** A chat or reply may enter the outbox with text or with claimed file ids. */
export function canEnqueueBody(body: string, fileIds: readonly string[]): boolean {
  const trimmed = body.trim();
  if (trimmed.length > 4000) {
    return false;
  }
  return trimmed.length > 0 || fileIds.length > 0;
}
