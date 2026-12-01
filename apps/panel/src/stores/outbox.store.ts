import { type Message, type MessageCreatedEvent, type MessageListPage } from "@abinest/contracts";
import { type InfiniteData } from "@tanstack/vue-query";
import { defineStore } from "pinia";
import { ref, watch } from "vue";

import { messagesApi } from "@/api/messages.api";
import { queryKeys } from "@/api/query-keys";
import { prependConfirmedMessage } from "@/lib/message-cache";
import { isUploadLimitError } from "@/lib/message-file";
import {
  chatCreatePayload,
  type OutboxFileRef,
  parseOutboxFileIds,
  parseOutboxFiles,
  persistedOutboxFiles,
  replyCreatePayload,
  threadCreatePayload,
} from "@/lib/outbox-files";
import { normalizeError } from "@/lib/problem-detail";
import { queryClient } from "@/plugins/query";
import { useAuthStore } from "@/stores/auth.store";
import { matchesInFlight } from "@/stores/outbox-match";

export type { OutboxFileRef };

export type OutboxKind = "chat" | "thread" | "reply";

export type OutboxStatus = "queued" | "sending" | "failed";

export interface OutboxAuthor {
  id: string;
  email: string;
  name: string | null;
  avatarUpdatedAt: string | Date | null;
}

export interface OutboxItem {
  clientId: string;
  roomId: string;
  kind: OutboxKind;
  threadId: string | null;
  parentId: string | null;
  quoteAuthorLabel: string | null;
  quoteBodyPreview: string | null;
  title: string | null;
  body: string;
  fileIds: string[];
  files: OutboxFileRef[];
  author: OutboxAuthor;
  enqueuedAt: string;
  status: OutboxStatus;
  errorCode: string | null;
}

export type OutboxDraft =
  | {
      kind: "chat";
      roomId: string;
      body: string;
      parentId?: string;
      quoteAuthorLabel?: string;
      quoteBodyPreview?: string;
      fileIds?: string[];
      files?: OutboxFileRef[];
    }
  | {
      kind: "thread";
      roomId: string;
      title: string;
      body: string;
      fileIds?: string[];
      files?: OutboxFileRef[];
    }
  | {
      kind: "reply";
      roomId: string;
      threadId: string;
      body: string;
      fileIds?: string[];
      files?: OutboxFileRef[];
    };

const FAILED_KEY_PREFIX = "abinest.outbox.failed.";

function failedStorageKey(userId: string): string {
  return `${FAILED_KEY_PREFIX}${userId}`;
}

function isOutboxKind(value: unknown): value is OutboxKind {
  return value === "chat" || value === "thread" || value === "reply";
}

function parseFailedItems(
  value: unknown,
  userId: string,
  avatarUpdatedAt: string | Date | null,
): OutboxItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const parsed: OutboxItem[] = [];
  for (const row of value) {
    if (!row || typeof row !== "object") {
      continue;
    }
    const item = row as Record<string, unknown>;
    const author = item.author;
    if (
      typeof item.clientId !== "string" ||
      typeof item.roomId !== "string" ||
      typeof item.body !== "string" ||
      typeof item.enqueuedAt !== "string" ||
      !isOutboxKind(item.kind) ||
      item.status !== "failed" ||
      !author ||
      typeof author !== "object"
    ) {
      continue;
    }
    const authorRow = author as Record<string, unknown>;
    if (authorRow.id !== userId || typeof authorRow.email !== "string") {
      continue;
    }
    const threadId = typeof item.threadId === "string" ? item.threadId : null;
    const parentId = typeof item.parentId === "string" ? item.parentId : null;
    const quoteAuthorLabel =
      typeof item.quoteAuthorLabel === "string" ? item.quoteAuthorLabel : null;
    const quoteBodyPreview =
      typeof item.quoteBodyPreview === "string" ? item.quoteBodyPreview : null;
    const title = typeof item.title === "string" ? item.title : null;
    if (item.kind === "reply" && !threadId) {
      continue;
    }
    if (item.kind === "thread" && !title) {
      continue;
    }
    if (item.kind === "chat" && parentId && (!quoteAuthorLabel || quoteBodyPreview === null)) {
      continue;
    }
    const name = authorRow.name;
    if (name !== null && typeof name !== "string") {
      continue;
    }
    const errorCode = typeof item.errorCode === "string" ? item.errorCode : null;
    if (item.errorCode !== null && item.errorCode !== errorCode) {
      continue;
    }
    const fileIds = parseOutboxFileIds(item.fileIds);
    if (!fileIds) {
      continue;
    }
    parsed.push({
      clientId: item.clientId,
      roomId: item.roomId,
      kind: item.kind,
      threadId: item.kind === "reply" ? threadId : null,
      parentId: item.kind === "chat" ? parentId : null,
      quoteAuthorLabel: item.kind === "chat" ? quoteAuthorLabel : null,
      quoteBodyPreview: item.kind === "chat" ? quoteBodyPreview : null,
      title: item.kind === "thread" ? title : null,
      body: item.body,
      fileIds,
      files: parseOutboxFiles(item.files),
      author: { id: userId, email: authorRow.email, name, avatarUpdatedAt },
      enqueuedAt: item.enqueuedAt,
      status: "failed",
      errorCode,
    });
  }
  return parsed;
}

function readFailed(userId: string, avatarUpdatedAt: string | Date | null): OutboxItem[] {
  try {
    const raw = localStorage.getItem(failedStorageKey(userId));
    if (!raw) {
      return [];
    }
    return parseFailedItems(JSON.parse(raw) as unknown, userId, avatarUpdatedAt);
  } catch {
    return [];
  }
}

function writeFailed(userId: string, failed: OutboxItem[]): void {
  try {
    const stored = failed.map((item) => ({
      ...item,
      files: persistedOutboxFiles(item.files),
    }));
    localStorage.setItem(failedStorageKey(userId), JSON.stringify(stored));
  } catch {
    // The row stays in memory when storage is full or blocked.
  }
}

function revokePreviews(item: OutboxItem | undefined): void {
  if (!item || typeof URL === "undefined") {
    return;
  }
  for (const file of item.files) {
    if (file.previewUrl) {
      URL.revokeObjectURL(file.previewUrl);
    }
  }
}

/** Session outbox for chat, thread, and reply sends. Not server state. */
export const useOutboxStore = defineStore("outbox", () => {
  const auth = useAuthStore();
  const items = ref<OutboxItem[]>([]);
  const acknowledgedIds = ref<string[]>([]);
  // Set only after this user's saved failures have been read, so an empty
  // list cannot wipe storage before that read.
  const persistedUserId = ref<string | null>(null);

  function restoreFailed(userId: string): void {
    persistedUserId.value = userId;
    const stamp = auth.user?.avatarUpdatedAt ?? null;
    const saved = readFailed(userId, stamp);
    if (saved.length === 0) {
      return;
    }
    const seen = new Set(items.value.map((item) => item.clientId));
    const next = saved.filter((item) => !seen.has(item.clientId));
    if (next.length > 0) {
      items.value = [...items.value, ...next];
    }
  }

  function persistFailed(): void {
    const userId = auth.user?.id;
    if (!userId || persistedUserId.value !== userId) {
      return;
    }
    writeFailed(
      userId,
      items.value.filter((item) => item.status === "failed" && item.author.id === userId),
    );
  }

  watch(items, persistFailed);

  watch(
    () => auth.user?.id ?? null,
    (id, previous) => {
      if (id === previous) {
        return;
      }
      if (previous) {
        persistedUserId.value = null;
        if (!id) {
          localStorage.removeItem(failedStorageKey(previous));
        }
        items.value = [];
        acknowledgedIds.value = [];
      }
      if (id) {
        restoreFailed(id);
      }
    },
  );

  if (auth.user?.id) {
    restoreFailed(auth.user.id);
  }

  function enqueue(draft: OutboxDraft): void {
    const user = auth.user;
    if (!user) {
      return;
    }

    const item: OutboxItem = {
      clientId: crypto.randomUUID(),
      roomId: draft.roomId,
      kind: draft.kind,
      threadId: draft.kind === "reply" ? draft.threadId : null,
      parentId: draft.kind === "chat" ? (draft.parentId ?? null) : null,
      quoteAuthorLabel: draft.kind === "chat" ? (draft.quoteAuthorLabel ?? null) : null,
      quoteBodyPreview: draft.kind === "chat" ? (draft.quoteBodyPreview ?? null) : null,
      title: draft.kind === "thread" ? draft.title : null,
      body: draft.body,
      fileIds: draft.fileIds ? [...draft.fileIds] : [],
      files: draft.files ? draft.files.map((file) => ({ ...file })) : [],
      author: {
        id: user.id,
        email: user.email,
        name: user.name ?? null,
        avatarUpdatedAt: user.avatarUpdatedAt ?? null,
      },
      enqueuedAt: new Date().toISOString(),
      status: "queued",
      errorCode: null,
    };
    items.value = [...items.value, item];
    void pump(draft.roomId);
  }

  function retry(clientId: string): void {
    const current = items.value.find((item) => item.clientId === clientId);
    if (current?.status !== "failed") {
      return;
    }
    items.value = items.value.map((item) =>
      item.clientId === clientId ? { ...item, status: "queued", errorCode: null } : item,
    );
    void pump(current.roomId);
  }

  function acceptCreated(event: MessageCreatedEvent): void {
    const callerId = auth.user?.id;
    if (!callerId) {
      return;
    }
    const match = items.value.find((item) => matchesInFlight(item, event, callerId));
    if (!match) {
      return;
    }
    revokePreviews(match);
    items.value = items.value.filter((item) => item.clientId !== match.clientId);
    acknowledge(event.message.id);
  }

  function acknowledge(id: string): void {
    if (acknowledgedIds.value.includes(id)) {
      return;
    }
    acknowledgedIds.value = [...acknowledgedIds.value, id];
  }

  function writeConfirmed(message: Message, kind: OutboxKind, threadId: string | null): void {
    const key =
      kind === "reply"
        ? queryKeys.messages.replies(threadId ?? message.parentId ?? "")
        : queryKeys.rooms.messages(message.roomId);
    queryClient.setQueryData<InfiniteData<MessageListPage, string | undefined>>(key, (current) =>
      prependConfirmedMessage(current, message),
    );
  }

  function settleSuccess(
    clientId: string,
    created: Message,
    userId: string,
    kind: OutboxKind,
    threadId: string | null,
  ): void {
    if (auth.user?.id !== userId) {
      return;
    }
    revokePreviews(items.value.find((item) => item.clientId === clientId));
    items.value = items.value.filter((item) => item.clientId !== clientId);
    acknowledge(created.id);
    writeConfirmed(created, kind, threadId);
  }

  function settleFailure(clientId: string, error: unknown, userId: string): void {
    if (auth.user?.id !== userId) {
      return;
    }
    const current = items.value.find((item) => item.clientId === clientId);
    if (current?.status !== "sending") {
      return;
    }
    const errorCode = normalizeError(error).code;
    if (isUploadLimitError(errorCode)) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.system.public });
    }
    items.value = items.value.map((item) =>
      item.clientId === clientId ? { ...item, status: "failed", errorCode } : item,
    );
  }

  async function send(item: OutboxItem): Promise<Message> {
    if (item.kind === "chat") {
      return messagesApi.createChat(item.roomId, chatCreatePayload(item));
    }
    if (item.kind === "reply") {
      return messagesApi.createReply(item.roomId, replyCreatePayload(item));
    }
    return messagesApi.createThread(item.roomId, threadCreatePayload(item));
  }

  async function pump(roomId: string): Promise<void> {
    if (items.value.some((item) => item.roomId === roomId && item.status === "sending")) {
      return;
    }
    const next = items.value.find((item) => item.roomId === roomId && item.status === "queued");
    const userId = auth.user?.id;
    if (!next || !userId) {
      return;
    }

    items.value = items.value.map((item) =>
      item.clientId === next.clientId ? { ...item, status: "sending", errorCode: null } : item,
    );

    try {
      const created = await send(next);
      settleSuccess(next.clientId, created, userId, next.kind, next.threadId);
    } catch (error: unknown) {
      settleFailure(next.clientId, error, userId);
    }

    await pump(roomId);
  }

  return { items, acknowledgedIds, enqueue, retry, acceptCreated };
});
