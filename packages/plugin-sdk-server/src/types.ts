import {
  type AuthUser,
  type CursorQuery,
  type PluginMemberPage,
  type PluginProject,
  type PluginRoom,
  type PluginUser,
  type PluginUserPage,
  type RoomKind,
  type RoomPlugin,
} from "@abinest/contracts";

export type PluginHttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type PluginRouteAuth = "session" | "public";

/**
 * What the host checks before `handle` runs. `room` reads `roomId` and `embed` reads `embedId`
 * from the query (`GET`, `DELETE`) or the JSON body (other methods). A scoped route needs
 * `auth: "session"`.
 */
export type PluginRouteScope = "room" | "embed";

/** The room a scoped call targets; the caller can see it and it passed `roomKinds`. */
export interface PluginReqRoom {
  id: string;
  kind: RoomKind;
  archived: boolean;
  /** Null for a room that belongs to no project, such as a group. */
  projectId: string | null;
  /** Set for a `PLUGIN` room, otherwise null. It may belong to another plugin. */
  plugin: RoomPlugin | null;
}

/** The plugin embed a `scope: "embed"` call targets, resolved by the host from `embedId`. */
export interface PluginReqEmbed {
  id: string;
  kind: string;
  ref: string;
}

export interface PluginReqCtx {
  auth: { user: AuthUser | null };
  query: unknown;
  body: unknown;
  /** Set for `room` and `embed` routes, otherwise null. */
  room: PluginReqRoom | null;
  /** Set for `embed` routes, otherwise null. */
  embed: PluginReqEmbed | null;
}

export interface PluginRoute {
  method: PluginHttpMethod;
  path: string;
  auth?: PluginRouteAuth;
  scope?: PluginRouteScope;
  /** Room kinds a scoped route accepts; requires `scope`. Any other kind gets `409`. */
  roomKinds?: readonly RoomKind[];
  // eslint-disable-next-line @typescript-eslint/method-signature-style -- see the signature style section of packages/api-baseline/README.md
  handle(req: PluginReqCtx): unknown;
}

export interface PluginLogger {
  info: (message: string) => void;
  warn: (message: string) => void;
  error: (message: string) => void;
}

export interface PluginCommandCtx {
  name: string;
  args: string;
  roomId: string;
  messageId: string;
  userId: string;
}

export interface PluginCommand {
  name: string;
  /** Shown next to the command in the composer popover. */
  description?: string;
  // eslint-disable-next-line @typescript-eslint/method-signature-style -- see the signature style section of packages/api-baseline/README.md
  handle(cmd: PluginCommandCtx): unknown;
}

export interface PluginRoomTypeDefinition {
  /** Lowercase letters, digits and `-`, starting with a letter, at most 32 characters. */
  type: string;
}

/**
 * Picks one instance of a channel. A `scope: "room"` channel needs `roomId` and may add `key`;
 * a channel without a scope needs `key` and takes no `roomId`.
 */
export interface PluginChannelTarget {
  roomId?: string;
  /** 1 to 128 letters, digits, `_` or `-`. */
  key?: string;
}

export interface PluginChannelAuthorizeCtx {
  user: AuthUser;
  /** Set for `scope: "room"` channels, otherwise null. */
  room: PluginReqRoom | null;
  key: string | null;
}

export interface PluginChannelDefinition {
  /** Lowercase letters, digits and `-`, starting with a letter, at most 32 characters. */
  name: string;
  /** With `room`, only users who can see the target room may subscribe. */
  scope?: "room";
  /** Room kinds the channel accepts; requires `scope`. */
  roomKinds?: readonly RoomKind[];
  /**
   * Decides who may subscribe, after the host's own checks. Only `true` grants; any other result,
   * a throw or a timeout denies. Required without `scope`.
   */
  // eslint-disable-next-line @typescript-eslint/method-signature-style -- see the signature style section of packages/api-baseline/README.md
  authorize?(ctx: PluginChannelAuthorizeCtx): unknown;
}

export interface PluginDb {
  readonly url: string;
  readonly schema: string;
  readonly migrate: boolean;
}

export type PluginPageInput = Partial<Pick<CursorQuery, "cursor" | "limit">>;

export interface PluginAppCtx {
  readonly pluginId: string;
  readonly version: string;
  readonly root: string;
  readonly log: PluginLogger;
  readonly db: PluginDb;
  readonly routes: {
    register: (route: PluginRoute) => void;
  };
  readonly commands: {
    register: (command: PluginCommand) => void;
  };
  /**
   * Lookups read as the plugin, not as the signed-in user: they see every user and project. Take
   * ids from `req.room` or your own data; check an id taken from the request body before using it.
   */
  readonly users: {
    /** At most 100 ids. Unknown ids are left out; the rest keep the given order. */
    get: (ids: readonly string[]) => Promise<PluginUser[]>;
    /** Name or email contains the trimmed query (2 to 120 characters), or the query is an id. */
    search: (query: string) => Promise<PluginUser[]>;
  };
  readonly projects: {
    get: (projectId: string) => Promise<PluginProject | null>;
    /** Rejects with `PROJECT_NOT_FOUND` for an unknown project. */
    members: (projectId: string, page?: PluginPageInput) => Promise<PluginMemberPage>;
  };
  readonly rooms: {
    /** Declares a room type whose whole body the plugin's panel entry renders. */
    registerType: (roomType: PluginRoomTypeDefinition) => void;
    /** Null for a `PRIVATE` room or a plugin room whose plugin is not enabled, as for a missing one. */
    get: (roomId: string) => Promise<PluginRoom | null>;
    /**
     * The people who can see the room now: a group's remaining participants, otherwise the
     * project's members. Rejects with `ROOM_NOT_FOUND` where `get` returns null.
     */
    participants: (roomId: string, page?: PluginPageInput) => Promise<PluginUserPage>;
  };
  readonly messages: {
    send: (input: { roomId: string; body: string }) => unknown;
  };
  readonly embeds: {
    /**
     * Registers a card for a room and resolves with the host embed id. Members place it in a
     * message as `<plugin:{id}>`. Only existing, non-archived chat or group rooms are accepted.
     */
    create: (input: { roomId: string; kind: string; ref: string }) => Promise<{ id: string }>;
  };
  readonly realtime: {
    /** Declares a channel; only callable during `start`. */
    registerChannel: (channel: PluginChannelDefinition) => void;
    /**
     * Sends a live event to the current subscribers of one channel instance. `event` is
     * dot-separated lowercase segments of at most 64 characters, such as `card.moved`. The host
     * does not store or replay `data`, so it must hold nothing a subscriber may not see: a JSON
     * object of at most 65536 UTF-8 bytes.
     */
    publish: (
      input: PluginChannelTarget & {
        channel: string;
        event: string;
        data: Record<string, unknown>;
      },
    ) => Promise<void>;
    /**
     * Unsubscribes one user from a channel instance. The user may subscribe again, so make
     * `authorize` refuse them in your own data first, then kick.
     */
    kick: (input: PluginChannelTarget & { channel: string; userId: string }) => Promise<void>;
    /** Unsubscribes everyone from a channel instance; later subscriptions are checked as usual. */
    close: (input: PluginChannelTarget & { channel: string }) => Promise<void>;
  };
}

export interface PluginDefinition {
  // eslint-disable-next-line @typescript-eslint/method-signature-style -- see the signature style section of packages/api-baseline/README.md
  start(app: PluginAppCtx): unknown;
  // eslint-disable-next-line @typescript-eslint/method-signature-style -- see the signature style section of packages/api-baseline/README.md
  stop?(): unknown;
}
