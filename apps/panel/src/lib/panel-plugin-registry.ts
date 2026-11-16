import {
  PANEL_SLOT_IDS,
  type PanelPluginRuntimeCtx,
  type PanelSlotId,
} from "@abinest/plugin-sdk-panel";
import { shallowReactive, type Component } from "vue";

export interface SlotRegistration {
  slot: PanelSlotId;
  component: Component;
}

export interface SlotEntry {
  pluginId: string;
  component: Component;
  ctx: PanelPluginRuntimeCtx;
}

export function isPanelSlotId(value: unknown): value is PanelSlotId {
  return typeof value === "string" && (PANEL_SLOT_IDS as readonly string[]).includes(value);
}

export interface SetupRegistrations {
  /** Passed to the plugin as `ctx.slots`. */
  slots: { register(slot: string, component: Component): void };
  /** Seals the buffer and returns it, or null when any registration was invalid. */
  finish(): SlotRegistration[] | null;
}

/**
 * Registrations made during `setup` are buffered so a plugin that fails midway leaves nothing
 * behind. After `finish()` the buffer is sealed and later `register` calls throw.
 */
export function createSetupRegistrations(pluginId: string): SetupRegistrations {
  const buffer: SlotRegistration[] = [];
  let sealed = false;
  let invalid = false;
  return {
    slots: {
      register(slot, component) {
        if (sealed) {
          throw new Error(`plugin ${pluginId}: slots.register is only available during setup`);
        }
        if (!isPanelSlotId(slot)) {
          invalid = true;
          throw new Error(`plugin ${pluginId}: unknown slot "${String(slot)}"`);
        }
        buffer.push({ slot, component });
      },
    },
    finish() {
      sealed = true;
      return invalid ? null : buffer;
    },
  };
}

export interface SlotRegistry {
  /** Committing a plugin replaces any earlier registrations of the same plugin. */
  commit(pluginId: string, registrations: SlotRegistration[], ctx: PanelPluginRuntimeCtx): void;
  /** Reactive read, ordered by `pluginId`. */
  entriesFor(slot: PanelSlotId): readonly SlotEntry[];
}

export function createSlotRegistry(): SlotRegistry {
  const bySlot = shallowReactive(new Map<PanelSlotId, SlotEntry[]>());
  return {
    commit(pluginId, registrations, ctx) {
      for (const slot of PANEL_SLOT_IDS) {
        const kept = (bySlot.get(slot) ?? []).filter((entry) => entry.pluginId !== pluginId);
        const added = registrations
          .filter((registration) => registration.slot === slot)
          .map((registration) => ({ pluginId, component: registration.component, ctx }));
        if (added.length === 0 && kept.length === (bySlot.get(slot) ?? []).length) {
          continue;
        }
        bySlot.set(
          slot,
          [...kept, ...added].sort((a, b) =>
            a.pluginId < b.pluginId ? -1 : a.pluginId > b.pluginId ? 1 : 0,
          ),
        );
      }
    },
    entriesFor(slot) {
      return bySlot.get(slot) ?? [];
    },
  };
}

export const panelSlots = createSlotRegistry();
