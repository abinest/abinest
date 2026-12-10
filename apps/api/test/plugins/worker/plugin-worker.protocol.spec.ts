import {
  pluginRegistrationsSchema,
  pluginWorkerDataSchema,
} from "../../../src/plugins/worker/plugin-worker.protocol";

const validData = {
  pluginId: "hello",
  version: "0.0.1",
  root: "/plugins/hello",
  entry: "/plugins/hello/dist/index.js",
  db: {
    url: "postgresql://u:p@h:5432/d?schema=p_hello",
    schema: "p_hello",
    migrate: true,
  },
};

describe("pluginWorkerDataSchema", () => {
  it("accepts a complete payload", () => {
    expect(pluginWorkerDataSchema.parse(validData)).toEqual(validData);
  });

  it.each([
    ["missing entry", { ...validData, entry: undefined }],
    ["empty plugin id", { ...validData, pluginId: "" }],
    ["db migrate not boolean", { ...validData, db: { ...validData.db, migrate: "yes" } }],
  ])("rejects %s", (_name, value) => {
    expect(pluginWorkerDataSchema.safeParse(value).success).toBe(false);
  });
});

describe("pluginRegistrationsSchema", () => {
  it("accepts routes with and without auth and commands", () => {
    const parsed = pluginRegistrationsSchema.parse({
      routes: [
        { method: "GET", path: "/ping", auth: "session", handlerId: 0 },
        { method: "GET", path: "/health", auth: undefined, handlerId: 1 },
      ],
      commands: [{ name: "hello", handlerId: 2 }],
      roomTypes: [],
      channels: [],
    });
    expect(parsed.routes).toHaveLength(2);
    expect(parsed.commands[0]?.name).toBe("hello");
  });

  it.each([
    [
      "unknown method",
      {
        routes: [{ method: "TRACE", path: "/x", handlerId: 0 }],
        commands: [],
        roomTypes: [],
        channels: [],
      },
    ],
    [
      "unknown auth",
      {
        routes: [{ method: "GET", path: "/x", auth: "any", handlerId: 0 }],
        commands: [],
        roomTypes: [],
        channels: [],
      },
    ],
    [
      "negative handler id",
      { routes: [], commands: [{ name: "a", handlerId: -1 }], roomTypes: [], channels: [] },
    ],
    ["missing commands", { routes: [], roomTypes: [], channels: [] }],
    ["missing room types", { routes: [], commands: [], channels: [] }],
    ["missing channels", { routes: [], commands: [], roomTypes: [] }],
  ])("rejects %s", (_name, value) => {
    expect(pluginRegistrationsSchema.safeParse(value).success).toBe(false);
  });
});

describe("pluginRegistrationsSchema room types", () => {
  const withTypes = (...types: string[]) => ({
    routes: [],
    commands: [],
    roomTypes: types.map((type) => ({ type })),
    channels: [],
  });

  it("accepts valid distinct types", () => {
    const value = withTypes("board", "kanban-2", "a".repeat(32));
    expect(pluginRegistrationsSchema.parse(value)).toEqual(value);
  });

  it.each(["Board", "board_1", "1board", "", "a".repeat(33)])("rejects the type %j", (type) => {
    expect(pluginRegistrationsSchema.safeParse(withTypes(type)).success).toBe(false);
  });

  it("rejects the same type twice", () => {
    expect(pluginRegistrationsSchema.safeParse(withTypes("board", "board")).success).toBe(false);
  });
});

describe("pluginRegistrationsSchema room kinds", () => {
  it("accepts a route scoped to plugin rooms", () => {
    const route = {
      method: "GET",
      path: "/board",
      scope: "room",
      roomKinds: ["PLUGIN"],
      handlerId: 0,
    };
    const parsed = pluginRegistrationsSchema.parse({
      routes: [route],
      commands: [],
      roomTypes: [],
      channels: [],
    });
    expect(parsed.routes[0]?.roomKinds).toEqual(["PLUGIN"]);
  });
});

describe("pluginRegistrationsSchema channels", () => {
  const withChannels = (...channels: object[]) => ({
    routes: [],
    commands: [],
    roomTypes: [],
    channels,
  });

  it("accepts a room-scoped channel and an unscoped one with authorize", () => {
    const value = withChannels(
      { name: "cards", scope: "room", roomKinds: ["CHAT", "GROUP"] },
      { name: "session", authorizeHandlerId: 0 },
    );
    expect(pluginRegistrationsSchema.parse(value)).toEqual(value);
  });

  it.each(["Cards", "card_room", "1cards", "", "a:b", "a".repeat(33)])(
    "rejects the channel name %j",
    (name) => {
      const value = withChannels({ name, scope: "room" });
      expect(pluginRegistrationsSchema.safeParse(value).success).toBe(false);
    },
  );

  it("rejects the same name twice", () => {
    const value = withChannels(
      { name: "cards", scope: "room" },
      { name: "cards", authorizeHandlerId: 0 },
    );
    expect(pluginRegistrationsSchema.safeParse(value).success).toBe(false);
  });

  it("rejects an unknown scope", () => {
    const value = withChannels({ name: "cards", scope: "embed" });
    expect(pluginRegistrationsSchema.safeParse(value).success).toBe(false);
  });
});
