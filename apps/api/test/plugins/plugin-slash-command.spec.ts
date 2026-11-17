import { parseSlashCommand } from "../../src/plugins/plugin-slash-command";

describe("parseSlashCommand", () => {
  it("parses a name and trimmed args", () => {
    expect(parseSlashCommand("/hello")).toEqual({ name: "hello", args: "" });
    expect(parseSlashCommand("  /hello Kutay  ")).toEqual({ name: "hello", args: "Kutay" });
    expect(parseSlashCommand("/hello   Kutay  extra")).toEqual({
      name: "hello",
      args: "Kutay  extra",
    });
  });

  it("rejects non-command bodies", () => {
    expect(parseSlashCommand("")).toBeUndefined();
    expect(parseSlashCommand("hello")).toBeUndefined();
    expect(parseSlashCommand("//hello")).toBeUndefined();
    expect(parseSlashCommand("/Hello")).toBeUndefined();
    expect(parseSlashCommand("/shrug_me")).toBeUndefined();
  });
});
