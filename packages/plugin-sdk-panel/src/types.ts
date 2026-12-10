import type { Component, Ref } from "vue";

export const PANEL_SLOT_IDS = ["room.header.actions"] as const;

export type PanelSlotId = (typeof PANEL_SLOT_IDS)[number];

export type PanelRoomKind = "ANNOUNCEMENT" | "CHAT" | "PRIVATE" | "GROUP" | "PLUGIN";

export interface PanelSlotProps {
  "room.header.actions": {
    roomId: string;
    roomKind: PanelRoomKind;
    archived: boolean;
  };
}

type ComponentPropsOf<C> = C extends abstract new (...args: never[]) => { $props: infer P }
  ? P
  : C extends (props: infer P, ...rest: never[]) => unknown
    ? P
    : never;

/**
 * Accepts any component whose props the slot's props are assignable to, so a component may
 * declare fewer props than the slot passes but never an incompatible type.
 */
export type PanelSlotComponent<S extends PanelSlotId, C extends Component = Component> =
  PanelSlotProps[S] extends ComponentPropsOf<C> ? C : never;

export type PluginApiQuery = Record<string, string | number | boolean | undefined>;

/** Client for the plugin's own backend, rooted at `/api/v1/ext/<pluginId>`. */
export interface PluginApi {
  get<T = unknown>(path: string, query?: PluginApiQuery): Promise<T>;
  post<T = unknown>(path: string, body?: unknown): Promise<T>;
  put<T = unknown>(path: string, body?: unknown): Promise<T>;
  patch<T = unknown>(path: string, body?: unknown): Promise<T>;
  delete<T = unknown>(path: string): Promise<T>;
}

/** Room kinds that can host a composer action; the other kinds have no embeds. */
export type PanelComposerRoomKind = Extract<PanelRoomKind, "CHAT" | "GROUP">;

/** Props the host passes to an embed renderer. */
export interface PanelEmbedRendererProps {
  embedId: string;
  roomId: string;
  kind: string;
  /** The plugin's own reference from `embeds.create`. Not `ref`: Vue reserves that name. */
  embedRef: string;
  /** Latest data from `embeds.publish`; null until the first update arrives while the room is open. */
  data: Readonly<Record<string, unknown>> | null;
}

export type PanelEmbedRendererComponent<C extends Component = Component> =
  PanelEmbedRendererProps extends ComponentPropsOf<C> ? C : never;

/**
 * What the host passes when a member activates a composer action: the plugin's runtime context
 * (`api`, `t`, `locale`, ...) plus the room. The plugin mounts its own UI, such as a modal, and
 * owns its focus, Escape handling and unmounting.
 */
export type PanelComposerActivation = PanelPluginRuntimeCtx & {
  readonly roomId: string;
  readonly roomKind: PanelComposerRoomKind;
  /**
   * Puts a card chip for an embed id (from `embeds.create`) into the member's draft, at the
   * caret or at the end. Returns false, and changes nothing, for an id that cannot sit in a
   * token or after `signal` aborted. It never sends the message.
   */
  insert(embedId: string): boolean;
  /** Aborted when the member switches rooms or the composer goes away; close your UI then. */
  readonly signal: AbortSignal;
};

export interface PanelComposerAction {
  /** Lowercase letters, digits and single hyphens, starting with a letter; 1 to 64 characters; unique within the plugin. */
  id: string;
  /** Key in the plugin's catalog, used as the control's tooltip and accessible name. */
  label: string;
  icon: Component;
  roomKinds: readonly PanelComposerRoomKind[];
  /** Called once per activation. A throw or rejection is logged by the host. */
  onActivate(activation: PanelComposerActivation): void | Promise<void>;
}

export interface PanelEmbedRenderer<C extends Component = Component> {
  /** The embed kind this renderer draws, as passed to `embeds.create`. */
  kind: string;
  component: PanelEmbedRendererComponent<C>;
}

/** Props the host passes to a room renderer. */
export interface PanelRoomRendererProps {
  roomId: string;
  roomType: string;
  archived: boolean;
}

export type PanelRoomRendererComponent<C extends Component = Component> =
  PanelRoomRendererProps extends ComponentPropsOf<C> ? C : never;

export interface PanelRoomRenderer<C extends Component = Component> {
  /** The room type this renderer draws, as passed to `rooms.registerType`. */
  type: string;
  /** Key in the plugin's catalog, used to name the room type. */
  label: string;
  icon: Component;
  /** The whole body of the room, below the host's header. */
  component: PanelRoomRendererComponent<C>;
}

/** Nested translations; leaves are strings. Interpolation uses `{name}`. */
export interface PluginCatalog {
  readonly [key: string]: string | PluginCatalog;
}

/** Catalogs by locale. `en` is required; locales the panel does not support are ignored. */
export type PluginCatalogs = { readonly en: PluginCatalog } & Readonly<
  Record<string, PluginCatalog>
>;

export type PluginTranslate = (
  key: string,
  values?: Readonly<Record<string, string | number>>,
) => string;

export interface PanelPluginComposer {
  /** Available only while `setup` runs. */
  registerAction(action: PanelComposerAction): void;
}

export interface PanelPluginEmbeds {
  /** Available only while `setup` runs. One renderer per kind. */
  registerRenderer<C extends Component>(renderer: PanelEmbedRenderer<C>): void;
}

export interface PanelPluginRooms {
  /** Available only while `setup` runs. One renderer per room type. */
  registerRenderer<C extends Component>(renderer: PanelRoomRenderer<C>): void;
}

export interface PanelPluginI18n {
  /** Available only while `setup` runs; call once. */
  register(catalogs: PluginCatalogs): void;
}

export interface PanelPluginSlots {
  /** Available only while `setup` runs; registrations commit when `setup` settles successfully. */
  register<S extends PanelSlotId, C extends Component>(
    slot: S,
    component: PanelSlotComponent<S, C>,
  ): void;
}

export interface PanelPluginCtx {
  readonly pluginId: string;
  readonly version: string;
  readonly api: PluginApi;
  readonly slots: PanelPluginSlots;
  readonly composer: PanelPluginComposer;
  readonly embeds: PanelPluginEmbeds;
  readonly rooms: PanelPluginRooms;
  readonly i18n: PanelPluginI18n;
}

export interface PanelPluginRealtime {
  /**
   * Listens for this plugin's own `realtime.publish` events in a room and returns a function that
   * stops listening. Events are neither stored nor replayed, so one sent while the socket was down
   * is lost; refetch the room's state from the plugin's API in `onReconnect`. Called inside a Vue
   * effect scope, such as a component's `setup`, it also stops listening when that scope is
   * disposed. A handler that throws or rejects is logged and does not affect other listeners.
   */
  on(
    roomId: string,
    event: string,
    handler: (data: Readonly<Record<string, unknown>>) => unknown,
  ): () => void;
  /**
   * Calls `handler` after every successful socket connect, the first one included, once the panel
   * has re-subscribed `roomId` and the server has acknowledged it. It is not called when `roomId`
   * is not the open room or the server rejects the subscription. Returns a function that stops
   * listening, and also stops when the calling effect scope is disposed.
   */
  onReconnect(roomId: string, handler: () => unknown): () => void;
}

export type PanelAvatarSize = "thumb" | "sm";

export interface PanelUser {
  readonly id: string;
  readonly email: string;
  readonly name: string | null;
  readonly avatarUpdatedAt: string | null;
  /** For display only; plugin routes must authorize with `auth.user`. */
  readonly role: "USER" | "ADMIN";
}

/** What slot components can read through `usePluginContext()`. */
export type PanelPluginRuntimeCtx = Omit<
  PanelPluginCtx,
  "slots" | "composer" | "embeds" | "rooms" | "i18n"
> & {
  /** Translates a key in this plugin's catalog (`en` fallback, then the key itself). */
  readonly t: PluginTranslate;
  /** The panel's active locale; reactive. */
  readonly locale: Readonly<Ref<string>>;
  readonly realtime: PanelPluginRealtime;
  /** The signed-in user, or null once the session has ended; reactive. */
  me(): PanelUser | null;
  avatarUrl(
    user: { id: string; avatarUpdatedAt: string | null },
    size: PanelAvatarSize,
  ): string | null;
};

export interface PanelPluginDefinition {
  setup(ctx: PanelPluginCtx): void | Promise<void>;
}
