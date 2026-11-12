import {
  ensurePluginPostgresSchema,
  pluginDatabaseUrl,
  pluginPostgresSchema,
} from "./plugin-schema";

describe("pluginPostgresSchema", () => {
  it("maps hello to plugin_hello", () => {
    expect(pluginPostgresSchema("hello")).toBe("plugin_hello");
  });

  it("maps hyphenated ids to underscores", () => {
    expect(pluginPostgresSchema("my-bot")).toBe("plugin_my_bot");
  });
});

describe("pluginDatabaseUrl", () => {
  it("sets the schema query param", () => {
    const url = pluginDatabaseUrl(
      "postgresql://abitrack:abitrack@127.0.0.1:5432/abitrack?schema=public",
      "plugin_hello",
    );
    expect(new URL(url).searchParams.get("schema")).toBe("plugin_hello");
  });
});

describe("ensurePluginPostgresSchema", () => {
  it("creates the plugin schema with CREATE SCHEMA IF NOT EXISTS", async () => {
    const prisma = { $executeRawUnsafe: jest.fn().mockResolvedValue(undefined) };
    await ensurePluginPostgresSchema(prisma, "plugin_hello");
    expect(prisma.$executeRawUnsafe).toHaveBeenCalledWith(
      'CREATE SCHEMA IF NOT EXISTS "plugin_hello"',
    );
  });
});
