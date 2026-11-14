import type { Component } from "vue";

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
}

/** What slot components can read through `usePluginContext()`. */
export type PanelPluginRuntimeCtx = Omit<PanelPluginCtx, "slots">;

export interface PanelPluginDefinition {
  setup(ctx: PanelPluginCtx): void | Promise<void>;
}
