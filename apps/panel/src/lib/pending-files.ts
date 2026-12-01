import { type File as UploadedFile, type UploadLimits } from "@abinest/contracts";

// `import type`: node:test strips an inline type import to a runtime import it cannot resolve.
import type { UploadRuleViolation } from "./message-file";

export interface PendingFile {
  clientKey: string;
  originalName: string;
  mimeType: string;
  byteSize: number;
  previewUrl: string | null;
  fileId: string | null;
  uploading: boolean;
  progress: number;
}

export interface FileUploadRequest {
  signal?: AbortSignal;
  onProgress?: (percent: number) => void;
}

export interface PendingFilesSnapshot {
  files: PendingFile[];
  errorCode: string | null;
  rejected: UploadRuleViolation | null;
  /** True from the start of a send until it settles, including before the first upload. */
  claiming: boolean;
}

export interface ClaimedPendingFile {
  id: string;
  originalName: string;
  mimeType: string;
  byteSize: number;
  previewUrl: string | null;
}

export interface PendingFilesClient {
  upload(file: File, options?: FileUploadRequest): Promise<UploadedFile>;
  remove(id: string): Promise<void>;
  /** The last known limits, or null while they are unknown. */
  limits(): UploadLimits | null;
  /** A current read, resolving to null when it fails. */
  readLimits(): Promise<UploadLimits | null>;
  localIssue(file: File, limits: UploadLimits | null): UploadRuleViolation | null;
  previewUrl(file: File): string | null;
  errorCode(error: unknown): string;
}

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const name = "name" in error ? error.name : null;
  const code = "code" in error ? error.code : null;
  return name === "CanceledError" || name === "AbortError" || code === "ERR_CANCELED";
}

function revoke(url: string | null): void {
  if (url && typeof URL.revokeObjectURL === "function") {
    URL.revokeObjectURL(url);
  }
}

function forgetUpload(client: PendingFilesClient, fileId: string): void {
  void client.remove(fileId).catch(() => undefined);
}

function clampPercent(percent: number): number {
  return Math.min(100, Math.max(0, Math.round(percent)));
}

function countIssue(count: number, limits: UploadLimits | null): UploadRuleViolation | null {
  const maxAttachments = limits?.maxAttachments ?? null;
  return maxAttachments !== null && count > maxAttachments
    ? { rule: "count", maxAttachments }
    : null;
}

export function createPendingFiles(
  client: PendingFilesClient,
  onChange?: (state: PendingFilesSnapshot) => void,
) {
  let files: PendingFile[] = [];
  let errorCode: string | null = null;
  let rejected: UploadRuleViolation | null = null;
  let claiming = false;
  let clearCount = 0;
  const sources = new Map<string, File>();
  const aborts = new Map<string, AbortController>();

  function snapshot(): PendingFilesSnapshot {
    return {
      files: files.map((file) => ({ ...file })),
      errorCode,
      rejected,
      claiming,
    };
  }

  function emit(): void {
    onChange?.(snapshot());
  }

  function dropLocal(clientKey: string): PendingFile | undefined {
    const current = files.find((file) => file.clientKey === clientKey);
    aborts.get(clientKey)?.abort();
    aborts.delete(clientKey);
    sources.delete(clientKey);
    revoke(current?.previewUrl ?? null);
    files = files.filter((file) => file.clientKey !== clientKey);
    return current;
  }

  function add(incoming: File[]): void {
    if (claiming) {
      return;
    }
    rejected = null;
    errorCode = null;
    const limits = client.limits();
    for (const file of incoming) {
      const issue = client.localIssue(file, limits) ?? countIssue(files.length + 1, limits);
      if (issue) {
        rejected ??= issue;
        continue;
      }
      const clientKey = crypto.randomUUID();
      sources.set(clientKey, file);
      files = [
        ...files,
        {
          clientKey,
          originalName: file.name,
          mimeType: file.type,
          byteSize: file.size,
          previewUrl: client.previewUrl(file),
          fileId: null,
          uploading: false,
          progress: 0,
        },
      ];
    }
    emit();
  }

  function remove(clientKey: string): void {
    const current = dropLocal(clientKey);
    rejected = null;
    if (current?.fileId) {
      forgetUpload(client, current.fileId);
    }
    emit();
  }

  function clear(): void {
    const leftoverIds = files.flatMap((file) => (file.fileId ? [file.fileId] : []));
    for (const file of files) {
      aborts.get(file.clientKey)?.abort();
      revoke(file.previewUrl);
    }
    files = [];
    sources.clear();
    aborts.clear();
    errorCode = null;
    rejected = null;
    clearCount += 1;
    emit();
    for (const fileId of leftoverIds) {
      forgetUpload(client, fileId);
    }
  }

  function brokenRule(limits: UploadLimits | null): UploadRuleViolation | null {
    for (const file of files) {
      const source = sources.get(file.clientKey);
      const issue = source ? client.localIssue(source, limits) : null;
      if (issue) {
        return issue;
      }
    }
    return countIssue(files.length, limits);
  }

  async function claimReady(): Promise<ClaimedPendingFile[] | null> {
    if (files.length === 0) {
      return [];
    }
    if (claiming) {
      return null;
    }

    claiming = true;
    errorCode = null;
    rejected = null;
    emit();
    try {
      return await uploadAll(clearCount);
    } finally {
      claiming = false;
      emit();
    }
  }

  async function uploadAll(startedAt: number): Promise<ClaimedPendingFile[] | null> {
    const limits = await client.readLimits();
    // A cleared queue belongs to another room by now, so nothing may be sent.
    if (clearCount !== startedAt) {
      return null;
    }
    rejected = brokenRule(limits);
    if (rejected) {
      return null;
    }

    const keys = files.map((file) => file.clientKey);
    for (const clientKey of keys) {
      const current = files.find((file) => file.clientKey === clientKey);
      if (!current || current.fileId) {
        continue;
      }
      const source = sources.get(clientKey);
      if (!source) {
        dropLocal(clientKey);
        emit();
        continue;
      }

      current.uploading = true;
      current.progress = 0;
      emit();

      const abort = new AbortController();
      aborts.set(clientKey, abort);
      try {
        const uploaded = await client.upload(source, {
          signal: abort.signal,
          onProgress(percent) {
            const row = files.find((file) => file.clientKey === clientKey);
            if (!row?.uploading) {
              return;
            }
            const next = clampPercent(percent);
            if (row.progress === next) {
              return;
            }
            row.progress = next;
            emit();
          },
        });
        aborts.delete(clientKey);
        const row = files.find((file) => file.clientKey === clientKey);
        if (!row) {
          // Chip was removed while POST /files was in flight.
          forgetUpload(client, uploaded.id);
          continue;
        }
        row.fileId = uploaded.id;
        row.uploading = false;
        row.progress = 100;
        row.originalName = uploaded.originalName;
        row.mimeType = uploaded.mimeType;
        row.byteSize = uploaded.byteSize;
        emit();
      } catch (error: unknown) {
        aborts.delete(clientKey);
        const row = files.find((file) => file.clientKey === clientKey);
        if (row) {
          row.uploading = false;
          row.progress = 0;
        }
        if (isAbortError(error) || !files.some((file) => file.clientKey === clientKey)) {
          emit();
          continue;
        }
        errorCode = client.errorCode(error);
        emit();
        return null;
      }
    }

    if (clearCount !== startedAt || files.some((file) => file.uploading || !file.fileId)) {
      return null;
    }

    const claimed = files.map((file) => ({
      id: file.fileId ?? "",
      originalName: file.originalName,
      mimeType: file.mimeType,
      byteSize: file.byteSize,
      previewUrl: file.previewUrl,
    }));
    files = [];
    sources.clear();
    aborts.clear();
    errorCode = null;
    emit();
    return claimed;
  }

  return { add, remove, clear, claimReady, snapshot };
}
