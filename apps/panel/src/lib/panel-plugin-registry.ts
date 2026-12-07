import { EMBED_KIND_PATTERN, PLUGIN_ROOM_TYPE_PATTERN } from "@abinest/contracts";
import {
  PANEL_SLOT_IDS,
  type PanelComposerAction,
  type PanelEmbedRenderer,
  type PanelPluginRuntimeCtx,
  type PanelRoomRenderer,
  type PanelSlotId,
  type PluginCatalog,
  type PluginCatalogs,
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

export interface SetupBundle {
  slots: SlotRegistration[];
  actions: PanelComposerAction[];
  renderers: PanelEmbedRenderer[];
  roomRenderers: PanelRoomRenderer[];
  /** Absent when the plugin registered no catalogs. */
  catalogs: PluginCatalogs | null;
}

export interface SetupRegistrations {
  /** Passed to the plugin as `ctx.slots`. */
  slots: { register(slot: string, component: Component): void };
  composer: { registerAction(action: PanelComposerAction): void };
  embeds: { registerRenderer<C extends Component>(renderer: PanelEmbedRenderer<C>): void };
  rooms: { registerRenderer<C extends Component>(renderer: PanelRoomRenderer<C>): void };
  i18n: { register(catalogs: PluginCatalogs): void };
  /** Seals the buffers and returns them, or null when any registration was invalid. */
  finish(): SetupBundle | null;
}

const ACTION_ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const ACTION_ID_MAX = 64;
const COMPOSER_ROOM_KINDS: readonly string[] = ["CHAT", "GROUP"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCatalog(value: unknown): boolean {
  return (
    isRecord(value) &&
    Object.values(value).every((leaf) => typeof leaf === "string" || isCatalog(leaf))
  );
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function hasCatalogKey(catalog: PluginCatalog, key: string): boolean {
  let node: unknown = catalog;
  for (const part of key.split(".")) {
    node = isRecord(node) && Object.hasOwn(node, part) ? node[part] : undefined;
  }
  return typeof node === "string";
}

/**
 * Registrations made during `setup` are buffered so a plugin that fails midway leaves nothing
 * behind. After `finish()` the buffer is sealed and later `register` calls throw. An invalid
 * registration throws to the plugin and discards every registration of that plugin.
 */
export function createSetupRegistrations(pluginId: string): SetupRegistrations {
  const slots: SlotRegistration[] = [];
  const actions: PanelComposerAction[] = [];
  const renderers: PanelEmbedRenderer[] = [];
  const roomRenderers: PanelRoomRenderer[] = [];
  let catalogs: PluginCatalogs | null = null;
  let sealed = false;
  let invalid = false;

  const fail = (message: string): never => {
    invalid = true;
    throw new Error(`plugin ${pluginId}: ${message}`);
  };
  const assertOpen = (api: string): void => {
    if (sealed) {
      throw new Error(`plugin ${pluginId}: ${api} is only available during setup`);
    }
  };

  return {
    slots: {
      register(slot, component) {
        assertOpen("slots.register");
        if (!isPanelSlotId(slot)) {
          fail(`unknown slot "${String(slot)}"`);
        }
        slots.push({ slot: slot as PanelSlotId, component });
      },
    },
    composer: {
      registerAction(input) {
        assertOpen("composer.registerAction");
        // Plugins are untrusted at runtime, so the declared type is not relied on.
        const action: unknown = input;
        if (!isRecord(action)) {
          return fail("composer action must be an object");
        }
        const id: unknown = action.id;
        if (typeof id !== "string" || id.length > ACTION_ID_MAX || !ACTION_ID_PATTERN.test(id)) {
          fail(`invalid composer action id "${String(id)}"`);
        }
        if (actions.some((existing) => existing.id === id)) {
          fail(`duplicate composer action "${String(id)}"`);
        }
        const kinds: unknown = action.roomKinds;
        if (
          !Array.isArray(kinds) ||
          kinds.length === 0 ||
          new Set(kinds).size !== kinds.length ||
          !kinds.every((kind) => COMPOSER_ROOM_KINDS.includes(kind as string))
        ) {
          fail(`composer action "${String(id)}" needs distinct CHAT or GROUP room kinds`);
        }
        if (!isNonEmptyString(action.label)) {
          fail(`composer action "${String(id)}" needs a label`);
        }
        if (!action.icon) {
          fail(`composer action "${String(id)}" needs an icon`);
        }
        if (typeof action.onActivate !== "function") {
          fail(`composer action "${String(id)}" needs an onActivate function`);
        }
        // Safe: every field the host reads was checked above.
        actions.push(input);
      },
    },
    embeds: {
      registerRenderer(input) {
        assertOpen("embeds.registerRenderer");
        const renderer: unknown = input;
        if (!isRecord(renderer)) {
          return fail("embed renderer must be an object");
        }
        const kind: unknown = renderer.kind;
        if (typeof kind !== "string" || !EMBED_KIND_PATTERN.test(kind)) {
          fail(`invalid embed kind "${String(kind)}"`);
        }
        if (renderers.some((existing) => existing.kind === kind)) {
          fail(`duplicate embed renderer "${String(kind)}"`);
        }
        if (!renderer.component) {
          fail(`embed renderer "${String(kind)}" needs a component`);
        }
        // Safe: same as for actions.
        renderers.push(input as unknown as PanelEmbedRenderer);
      },
    },
    rooms: {
      registerRenderer(input) {
        assertOpen("rooms.registerRenderer");
        const renderer: unknown = input;
        if (!isRecord(renderer)) {
          return fail("room renderer must be an object");
        }
        const type: unknown = renderer.type;
        if (typeof type !== "string" || !PLUGIN_ROOM_TYPE_PATTERN.test(type)) {
          fail(`invalid room type "${String(type)}"`);
        }
        if (roomRenderers.some((existing) => existing.type === type)) {
          fail(`duplicate room renderer "${String(type)}"`);
        }
        if (!isNonEmptyString(renderer.label)) {
          fail(`room renderer "${String(type)}" needs a label`);
        }
        if (!renderer.icon) {
          fail(`room renderer "${String(type)}" needs an icon`);
        }
        if (!renderer.component) {
          fail(`room renderer "${String(type)}" needs a component`);
        }
        // Safe: same as for actions.
        roomRenderers.push(input as unknown as PanelRoomRenderer);
      },
    },
    i18n: {
      register(value) {
        assertOpen("i18n.register");
        const input: unknown = value;
        if (catalogs !== null) {
          fail("i18n.register can only be called once");
        }
        if (!isRecord(input) || !isCatalog(input) || !isRecord(input.en)) {
          fail("i18n catalogs must be nested string maps with an `en` catalog");
        }
        catalogs = value;
      },
    },
    finish() {
      sealed = true;
      // Checked here because `setup` may register its catalogs after its renderers.
      const unlabeled = roomRenderers.find(
        (renderer) => !catalogs || !hasCatalogKey(catalogs.en, renderer.label),
      );
      if (unlabeled) {
        console.error(
          `plugin ${pluginId}: room renderer label "${unlabeled.label}" is not in its en catalog`,
        );
        return null;
      }
      return invalid ? null : { slots, actions, renderers, roomRenderers, catalogs };
    },
  };
}

export interface ActionEntry {
  pluginId: string;
  action: PanelComposerAction;
  ctx: PanelPluginRuntimeCtx;
}

export interface RendererEntry {
  pluginId: string;
  renderer: PanelEmbedRenderer;
  ctx: PanelPluginRuntimeCtx;
}

export interface RoomRendererEntry {
  /** `<pluginId>/<type>`, assigned by the host; neither part can contain "/". */
  id: string;
  pluginId: string;
  renderer: PanelRoomRenderer;
  ctx: PanelPluginRuntimeCtx;
}

/** The slice of vue-i18n the registry needs; injected so the registry stays free of app singletons. */
export interface CatalogTarget {
  /** Locales the panel supports; catalogs for any other locale are ignored. */
  locales: readonly string[];
  mergeLocaleMessage(locale: string, messages: Record<string, unknown>): void;
}

export interface SlotRegistry {
  /** Where plugin catalogs are merged; the app binds it once, before plugins load. */
  bindCatalogTarget(target: CatalogTarget): void;
  /** Where plugin catalogs are merged; the app binds it once, before plugins load. */
  bindCatalogTarget(target: CatalogTarget): void;
  /** Committing a plugin replaces any earlier registrations of the same plugin. */
  commit(pluginId: string, bundle: SetupBundle, ctx: PanelPluginRuntimeCtx): void;
  /** Reactive read, ordered by `pluginId`. */
  entriesFor(slot: PanelSlotId): readonly SlotEntry[];
  /** Reactive read, ordered by `pluginId` then registration order. */
  composerActions(): readonly ActionEntry[];
  /** Reactive read of the renderer one plugin registered for a kind. */
  rendererFor(pluginId: string, kind: string): RendererEntry | undefined;
  /** Reactive read of the renderer one plugin registered for a room type. */
  roomRendererFor(pluginId: string, type: string): RoomRendererEntry | undefined;
}

function byPluginId<T extends { pluginId: string }>(a: T, b: T): number {
  return a.pluginId < b.pluginId ? -1 : a.pluginId > b.pluginId ? 1 : 0;
}

export function createSlotRegistry(initialTarget?: CatalogTarget): SlotRegistry {
  let catalogTarget = initialTarget;
  const bySlot = shallowReactive(new Map<PanelSlotId, SlotEntry[]>());
  const actionsByPlugin = shallowReactive(new Map<string, ActionEntry[]>());
  const renderersByPlugin = shallowReactive(new Map<string, Map<string, RendererEntry>>());
  const roomRenderersByPlugin = shallowReactive(new Map<string, Map<string, RoomRendererEntry>>());

  function commitSlots(
    pluginId: string,
    registrations: SlotRegistration[],
    ctx: PanelPluginRuntimeCtx,
  ) {
    for (const slot of PANEL_SLOT_IDS) {
      const kept = (bySlot.get(slot) ?? []).filter((entry) => entry.pluginId !== pluginId);
      const added = registrations
        // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
        .filter((registration) => registration.slot === slot)
        .map((registration) => ({ pluginId, component: registration.component, ctx }));
      if (added.length === 0 && kept.length === (bySlot.get(slot) ?? []).length) {
        continue;
      }
      bySlot.set(slot, [...kept, ...added].sort(byPluginId));
    }
  }

  function mergeCatalogs(pluginId: string, catalogs: PluginCatalogs | null) {
    if (!catalogTarget || !catalogs) {
      return;
    }
    for (const locale of catalogTarget.locales) {
      const catalog = (catalogs as Readonly<Record<string, PluginCatalog | undefined>>)[locale];
      if (catalog) {
        // Everything lands under `plugins.<pluginId>`, so a plugin cannot overwrite host keys.
        catalogTarget.mergeLocaleMessage(locale, { plugins: { [pluginId]: catalog } });
      }
    }
  }

  return {
    bindCatalogTarget(target) {
      catalogTarget = target;
    },
    commit(pluginId, bundle, ctx) {
      commitSlots(pluginId, bundle.slots, ctx);
      actionsByPlugin.set(
        pluginId,
        bundle.actions.map((action) => ({ pluginId, action, ctx })),
      );
      renderersByPlugin.set(
        pluginId,
        new Map(
          bundle.renderers.map((renderer) => [renderer.kind, { pluginId, renderer, ctx }] as const),
        ),
      );
      roomRenderersByPlugin.set(
        pluginId,
        new Map(
          bundle.roomRenderers.map(
            (renderer) =>
              [
                renderer.type,
                { id: `${pluginId}/${renderer.type}`, pluginId, renderer, ctx },
              ] as const,
          ),
        ),
      );
      mergeCatalogs(pluginId, bundle.catalogs);
    },
    entriesFor(slot) {
      return bySlot.get(slot) ?? [];
    },
    composerActions() {
      return [...actionsByPlugin.values()].flat().sort(byPluginId);
    },
    rendererFor(pluginId, kind) {
      return renderersByPlugin.get(pluginId)?.get(kind);
    },
    roomRendererFor(pluginId, type) {
      return roomRenderersByPlugin.get(pluginId)?.get(type);
    },
  };
}

export const panelSlots = createSlotRegistry();
