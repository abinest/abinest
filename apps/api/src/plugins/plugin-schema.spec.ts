import { pluginDatabaseUrl, pluginPostgresSchema } from "./plugin-schema";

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
      "postgresql://abinest:abinest@127.0.0.1:5432/abinest?schema=public",
      "plugin_hello",
    );
    expect(new URL(url).searchParams.get("schema")).toBe("plugin_hello");
  });
});
