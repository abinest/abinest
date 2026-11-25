import { type File as UploadedFile } from "@abinest/contracts";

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
  rejected: boolean;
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
  localIssue(file: File): "mime" | "size" | null;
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

export function createPendingFiles(
  client: PendingFilesClient,
  onChange?: (state: PendingFilesSnapshot) => void,
) {
  let files: PendingFile[] = [];
  let errorCode: string | null = null;
  let rejected = false;
  const sources = new Map<string, File>();
  const aborts = new Map<string, AbortController>();

  function snapshot(): PendingFilesSnapshot {
    return {
      files: files.map((file) => ({ ...file })),
      errorCode,
      rejected,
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
    if (files.some((file) => file.uploading)) {
      return;
    }
    rejected = false;
    errorCode = null;
    for (const file of incoming) {
      if (client.localIssue(file)) {
        rejected = true;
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
    rejected = false;
    emit();
    for (const fileId of leftoverIds) {
      forgetUpload(client, fileId);
    }
  }

  async function claimReady(): Promise<ClaimedPendingFile[] | null> {
    if (files.length === 0) {
      return [];
    }
    if (files.some((file) => file.uploading)) {
      return null;
    }

    errorCode = null;
    rejected = false;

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
        sources.delete(clientKey);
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

    if (files.some((file) => file.uploading || !file.fileId)) {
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
    rejected = false;
    emit();
    return claimed;
  }

  return { add, remove, clear, claimReady, snapshot };
}
