import { type NotificationSoundMode } from "@abinest/contracts";

export const NOTIFICATION_SOUND_BATCH_MS = 400;
export const NOTIFICATION_SOUND_COOLDOWN_MS = 3_000;
export const NOTIFICATION_SOUND_CHANNEL = "abinest.notification-sound";

export type NotificationSoundKind = "general" | "mention";

export interface SoundGateInput {
  mode: NotificationSoundMode;
  mentioned: boolean;
  muted: boolean;
  foreground: boolean;
  increased: boolean;
  firstLoad: boolean;
}

/** Decide whether one unread event is allowed to enter the coalesce window. */
export function soundCandidate(input: SoundGateInput): NotificationSoundKind | null {
  if (input.firstLoad || !input.increased || input.foreground || input.mode === "SILENT") {
    return null;
  }
  if (input.muted && !input.mentioned) {
    return null;
  }
  if (input.mentioned) {
    return "mention";
  }
  if (input.mode === "MENTIONS") {
    return null;
  }
  return "general";
}

export function preloadSoundPaths(ids: {
  notificationSoundId: string;
  mentionSoundId: string;
}): string[] {
  const unique = [...new Set([ids.notificationSoundId, ids.mentionSoundId])];
  return unique.map((id) => `/sounds/${id}.mp3`);
}

export function isForegroundRoom(
  activeRoomId: string | null,
  roomId: string,
  documentVisible: boolean,
): boolean {
  return activeRoomId === roomId && documentVisible;
}

export interface SoundCooldownMessage {
  type: "cooldown";
  until: number;
}

export function createSoundScheduler(options: {
  play: (kind: NotificationSoundKind) => void;
  publish: (message: SoundCooldownMessage) => void;
  now?: () => number;
}): {
  push: (kind: NotificationSoundKind) => void;
  receive: (message: SoundCooldownMessage) => void;
  flush: () => void;
} {
  const now = options.now ?? (() => Date.now());
  let cooldownUntil = 0;
  let batch: NotificationSoundKind[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;

  function clearTimer(): void {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function flush(): void {
    clearTimer();
    const items = batch;
    batch = [];
    if (items.length === 0) {
      return;
    }
    const kind: NotificationSoundKind = items.includes("mention") ? "mention" : "general";
    cooldownUntil = now() + NOTIFICATION_SOUND_COOLDOWN_MS;
    options.play(kind);
    options.publish({ type: "cooldown", until: cooldownUntil });
  }

  return {
    push(kind) {
      if (now() < cooldownUntil) {
        return;
      }
      batch.push(kind);
      if (!timer) {
        timer = setTimeout(flush, NOTIFICATION_SOUND_BATCH_MS);
        (timer as { unref?: () => void }).unref?.();
      }
    },
    receive(message) {
      cooldownUntil = Math.max(cooldownUntil, message.until);
      batch = [];
      clearTimer();
    },
    flush,
  };
}
