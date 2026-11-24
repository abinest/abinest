import { type PluginEmbedUpdatedEvent } from "@abinest/contracts";
import { shallowReactive } from "vue";

export type EmbedData = Readonly<Record<string, unknown>>;

export interface EmbedDataStore {
  /** Switches the room whose events are kept; any other room's data is dropped. */
  open(roomId: string | null): void;
  /** Keeps the event's data when it is for the open room. Returns whether it was kept. */
  apply(event: PluginEmbedUpdatedEvent): boolean;
  /** Reactive read: null until the first event for this embed arrives in the open room. */
  dataFor(embedId: string): EmbedData | null;
}

/**
 * Live data of plugin cards in the open room. The host never stores it, so after a reload or a
 * room change a card starts from `null` until the plugin publishes again.
 */
export function createEmbedDataStore(): EmbedDataStore {
  // Shallow: `data` is the plugin's own object and is replaced whole by each event.
  const byEmbed = shallowReactive(new Map<string, EmbedData>());
  let openRoomId: string | null = null;
  return {
    open(roomId) {
      if (roomId === openRoomId) {
        return;
      }
      openRoomId = roomId;
      byEmbed.clear();
    },
    apply(event) {
      if (openRoomId === null || event.roomId !== openRoomId) {
        return false;
      }
      byEmbed.set(event.embedId, event.data);
      return true;
    },
    dataFor(embedId) {
      return byEmbed.get(embedId) ?? null;
    },
  };
}

export const embedData = createEmbedDataStore();
