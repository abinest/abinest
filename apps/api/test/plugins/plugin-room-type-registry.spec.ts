import { PluginRoomTypeRegistry } from "../../src/plugins/plugin-room-type-registry";

describe("PluginRoomTypeRegistry", () => {
  let registry: PluginRoomTypeRegistry;

  beforeEach(() => {
    registry = new PluginRoomTypeRegistry();
    registry.register("kanban-plugin", "board");
    registry.register("board-plugin", "wiki");
    registry.register("board-plugin", "board");
  });

  it("lists by plugin id and then type", () => {
    expect(registry.list()).toEqual([
      { pluginId: "board-plugin", type: "board" },
      { pluginId: "board-plugin", type: "wiki" },
      { pluginId: "kanban-plugin", type: "board" },
    ]);
  });

  it("keeps the same type of two plugins apart", () => {
    expect(registry.has("board-plugin", "board")).toBe(true);
    expect(registry.has("kanban-plugin", "board")).toBe(true);
    expect(registry.has("kanban-plugin", "wiki")).toBe(false);
    expect(registry.has("ghost", "board")).toBe(false);
  });

  it("clears only one plugin", () => {
    registry.clear("board-plugin");

    expect(registry.has("board-plugin", "board")).toBe(false);
    expect(registry.list()).toEqual([{ pluginId: "kanban-plugin", type: "board" }]);
  });
});
