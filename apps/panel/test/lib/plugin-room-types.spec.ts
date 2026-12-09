import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { pluginRoomChoices, pluginRoomOptions } from "../../src/lib/plugin-room-types.ts";

const entry = (pluginId: string, type: string) =>
  ({ id: `${pluginId}/${type}`, pluginId, renderer: { type }, ctx: {} }) as never;

describe("pluginRoomChoices", () => {
  const renderers = new Map([
    ["board-plugin/board", entry("board-plugin", "board")],
    ["kanban-plugin/board", entry("kanban-plugin", "board")],
    ["idle-plugin/sheet", entry("idle-plugin", "sheet")],
  ]);
  const rendererFor = (pluginId: string, type: string) => renderers.get(`${pluginId}/${type}`);

  it("offers only types that have both a server type and a loaded renderer", () => {
    const choices = pluginRoomChoices(
      [
        { pluginId: "board-plugin", type: "board" },
        { pluginId: "board-plugin", type: "timeline" },
        { pluginId: "kanban-plugin", type: "board" },
      ],
      rendererFor,
    );

    assert.deepEqual(
      choices.map((choice) => choice.entry.id),
      ["board-plugin/board", "kanban-plugin/board"],
    );
    assert.equal(choices[0]?.entry, renderers.get("board-plugin/board"));
  });

  it("offers nothing without server types", () => {
    assert.deepEqual(pluginRoomChoices([], rendererFor), []);
  });
});

describe("pluginRoomOptions", () => {
  const choice = (pluginId: string, label: string) =>
    ({
      pluginId,
      type: "board",
      entry: { id: `${pluginId}/board`, renderer: { label }, ctx: { t: (key: string) => key } },
    }) as never;

  it("adds the plugin id only to names that more than one choice has", () => {
    const options = pluginRoomOptions(
      [
        choice("board-plugin", "Board"),
        choice("kanban-plugin", "Board"),
        choice("talk-plugin", "Chat"),
        choice("sheet-plugin", "Sheet"),
      ],
      ["Thread", "Chat"],
    );

    assert.deepEqual(options, [
      { value: "board-plugin/board", label: "Board (board-plugin)" },
      { value: "kanban-plugin/board", label: "Board (kanban-plugin)" },
      { value: "talk-plugin/board", label: "Chat (talk-plugin)" },
      { value: "sheet-plugin/board", label: "Sheet" },
    ]);
  });
});
