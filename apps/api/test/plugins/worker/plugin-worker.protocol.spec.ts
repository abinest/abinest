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
    });
    expect(parsed.routes).toHaveLength(2);
    expect(parsed.commands[0]?.name).toBe("hello");
  });

  it.each([
    ["unknown method", { routes: [{ method: "TRACE", path: "/x", handlerId: 0 }], commands: [] }],
    [
      "unknown auth",
      { routes: [{ method: "GET", path: "/x", auth: "any", handlerId: 0 }], commands: [] },
    ],
    ["negative handler id", { routes: [], commands: [{ name: "a", handlerId: -1 }] }],
    ["missing commands", { routes: [] }],
  ])("rejects %s", (_name, value) => {
    expect(pluginRegistrationsSchema.safeParse(value).success).toBe(false);
  });
});
