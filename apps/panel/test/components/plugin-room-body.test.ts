import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, type FunctionalComponent } from "vue";

import PluginRoomBody from "@/components/rooms/PluginRoomBody.vue";
import { panelSlots } from "@/lib/panel-plugin-registry";
import { i18n } from "@/plugins/i18n";

const load = vi.hoisted(() => vi.fn<() => Promise<void>>());
vi.mock("@/plugins/panel-plugins/host", () => ({ loadPanelPluginsOnce: load }));

const boardSetup = vi.fn<() => void>();

const Board = defineComponent({
  props: {
    roomId: { type: String, required: true },
    roomType: { type: String, required: true },
    archived: Boolean,
    query: { type: Object, required: true },
  },
  setup(props) {
    boardSetup();
    const openedFor = props.roomId;
    return () =>
      h(
        "p",
        `${openedFor} ${props.roomId} ${props.roomType} ${props.archived} ${JSON.stringify(props.query)}`,
      );
  },
});

const Broken: FunctionalComponent = () => {
  throw new Error("board exploded");
};

function register(pluginId: string, component: unknown) {
  panelSlots.commit(
    pluginId,
    {
      slots: [],
      actions: [],
      renderers: [],
      roomRenderers: [{ type: "board", label: "label", icon: {}, component } as never],
      catalogs: null,
    },
    { pluginId, version: "1.0.0" } as never,
  );
}

function open(pluginId: string, query: Record<string, string> = {}) {
  return mount(PluginRoomBody, {
    props: { roomId: "room-a", plugin: { id: pluginId, type: "board" }, archived: false, query },
    global: { plugins: [i18n] },
  });
}

const unavailable = () => i18n.global.t("rooms.pluginUnavailable");

beforeEach(() => {
  load.mockResolvedValue(undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("PluginRoomBody", () => {
  it("passes the room to the renderer and starts it again for another room", async () => {
    register("board-plugin", Board);
    const wrapper = open("board-plugin");

    expect(wrapper.text()).toBe("room-a room-a board false {}");
    await wrapper.setProps({ roomId: "room-b", archived: true });
    expect(wrapper.text()).toBe("room-b room-b board true {}");
  });

  it("updates the query in place and starts again only for another room", async () => {
    register("query-plugin", Board);
    boardSetup.mockClear();
    const wrapper = open("query-plugin", { issue: "42" });
    await flushPromises();
    expect(wrapper.text()).toBe('room-a room-a board false {"issue":"42"}');

    await wrapper.setProps({ query: { issue: "43" } });
    expect(wrapper.text()).toBe('room-a room-a board false {"issue":"43"}');
    expect(boardSetup).toHaveBeenCalledTimes(1);

    await wrapper.setProps({ roomId: "room-b", query: {} });
    expect(wrapper.text()).toBe("room-b room-b board false {}");
    expect(boardSetup).toHaveBeenCalledTimes(2);
  });

  it("does not give the query to the unavailable placeholder", async () => {
    const wrapper = open("missing-plugin", { issue: "42" });
    await flushPromises();

    expect(wrapper.text()).toContain(unavailable());
    expect(wrapper.html()).not.toContain("query");
    expect(wrapper.html()).not.toContain("42");
  });

  it("shows the placeholder when the renderer throws", async () => {
    register("broken-plugin", Broken);
    const wrapper = open("broken-plugin");
    await flushPromises();

    expect(wrapper.text()).toContain(unavailable());
  });

  it("waits for the plugins to load before reporting a missing renderer", async () => {
    let finish = () => {};
    load.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    const wrapper = open("missing-plugin");

    expect(wrapper.text()).not.toContain(unavailable());
    finish();
    await flushPromises();
    expect(wrapper.text()).toContain(unavailable());
  });
});
