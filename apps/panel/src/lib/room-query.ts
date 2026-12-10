import { PLUGIN_ROOM_TYPE_PATTERN } from "@abinest/contracts";
import { type PanelRoomQuery } from "@abinest/plugin-sdk-panel";
import { type LocationQuery } from "vue-router";

const MAX_KEYS = 8;
const MAX_VALUE_LENGTH = 256;

export function parseRoomQuery(query: LocationQuery): PanelRoomQuery {
  const entries: [string, string][] = [];
  for (const [key, raw] of Object.entries(query)) {
    // Not `raw[0]`: vue-router puts an inherited member first for keys such as `constructor`.
    const value = [raw].flat().find((item) => typeof item === "string");
    if (
      PLUGIN_ROOM_TYPE_PATTERN.test(key) &&
      value !== undefined &&
      value.length <= MAX_VALUE_LENGTH
    ) {
      entries.push([key, value]);
    }
    if (entries.length === MAX_KEYS) {
      break;
    }
  }
  return Object.freeze(Object.fromEntries(entries));
}

export function isSameRoomQuery(left: PanelRoomQuery, right: PanelRoomQuery): boolean {
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) => left[key] === right[key]);
}

/** Takes unknown values because plugin bundles can call this without type checks. */
export function assertRoomQuery(query: Readonly<Record<string, unknown>>): void {
  const entries = Object.entries(query);
  if (entries.length > MAX_KEYS) {
    throw new Error(`a room query has at most ${MAX_KEYS} keys`);
  }
  for (const [key, value] of entries) {
    if (!PLUGIN_ROOM_TYPE_PATTERN.test(key)) {
      throw new Error(`invalid room query key "${key}"`);
    }
    if (typeof value !== "string" || value.length > MAX_VALUE_LENGTH) {
      throw new Error(
        `room query value of "${key}" must be a string of at most ${MAX_VALUE_LENGTH} characters`,
      );
    }
  }
}
