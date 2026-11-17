import { pluginDatabaseUrl, pluginPostgresSchema } from "../../src/plugins/plugin-schema";

describe("pluginPostgresSchema", () => {
  it("maps hello to p_hello", () => {
    expect(pluginPostgresSchema("hello")).toBe("p_hello");
  });

  it("maps hyphenated ids to underscores", () => {
    expect(pluginPostgresSchema("my-bot")).toBe("p_my_bot");
  });
});

describe("pluginDatabaseUrl", () => {
  it("sets the schema query param", () => {
    const url = pluginDatabaseUrl(
      "postgresql://abinest:abinest@127.0.0.1:5432/abinest?schema=public",
      "p_hello",
    );
    expect(new URL(url).searchParams.get("schema")).toBe("p_hello");
  });
});
