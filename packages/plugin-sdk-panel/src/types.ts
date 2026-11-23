import type { Component, Ref } from "vue";

export const PANEL_SLOT_IDS = ["room.header.actions"] as const;

export type PanelSlotId = (typeof PANEL_SLOT_IDS)[number];

export type PanelRoomKind = "ANNOUNCEMENT" | "CHAT" | "PRIVATE" | "GROUP";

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

/** Props the host passes to a composer action's dialog component. */
export interface PanelComposerDialogProps {
  roomId: string;
  roomKind: PanelComposerRoomKind;
}

/**
 * Events a dialog component can emit. `insert` hands the host an embed id (from `embeds.create`);
 * the host closes the dialog and puts the card into the member's draft.
 */
export interface PanelComposerDialogEmits {
  close: [];
  insert: [embedId: string];
}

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

export type PanelComposerDialogComponent<C extends Component = Component> =
  PanelComposerDialogProps extends ComponentPropsOf<C> ? C : never;

export type PanelEmbedRendererComponent<C extends Component = Component> =
  PanelEmbedRendererProps extends ComponentPropsOf<C> ? C : never;

export interface PanelComposerAction<C extends Component = Component> {
  /** Lowercase letters, digits and single hyphens, 1 to 64 characters; unique within the plugin. */
  id: string;
  /** Key in the plugin's catalog, used as the control's tooltip and accessible name. */
  label: string;
  icon: Component;
  roomKinds: readonly PanelComposerRoomKind[];
  dialog: {
    /** Key in the plugin's catalog. */
    title: string;
    component: PanelComposerDialogComponent<C>;
  };
}

export interface PanelEmbedRenderer<C extends Component = Component> {
  /** The embed kind this renderer draws, as passed to `embeds.create`. */
  kind: string;
  component: PanelEmbedRendererComponent<C>;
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
  registerAction<C extends Component>(action: PanelComposerAction<C>): void;
}

export interface PanelPluginEmbeds {
  /** Available only while `setup` runs. One renderer per kind. */
  registerRenderer<C extends Component>(renderer: PanelEmbedRenderer<C>): void;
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
  readonly i18n: PanelPluginI18n;
}

/** What slot components can read through `usePluginContext()`. */
export type PanelPluginRuntimeCtx = Omit<
  PanelPluginCtx,
  "slots" | "composer" | "embeds" | "i18n"
> & {
  /** Translates a key in this plugin's catalog (`en` fallback, then the key itself). */
  readonly t: PluginTranslate;
  /** The panel's active locale; reactive. */
  readonly locale: Readonly<Ref<string>>;
};

export interface PanelPluginDefinition {
  setup(ctx: PanelPluginCtx): void | Promise<void>;
}
