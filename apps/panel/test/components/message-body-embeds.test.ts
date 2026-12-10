import { type MessageEmbed } from "@abinest/contracts";
import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref, type FunctionalComponent } from "vue";

import { globalConfig } from "./helpers";

import MessageBody from "@/components/rooms/MessageBody.vue";
import { embedData } from "@/lib/embed-data-store";
import { panelSlots, type SetupBundle } from "@/lib/panel-plugin-registry";

const embed = (id: string, kind = "poll", ref = `ref_${id}`): MessageEmbed => ({
  id,
  pluginId: "poll-plugin",
  kind,
  ref,
});

const seen = { mounts: 0, props: [] as Record<string, unknown>[] };

// Counts mounts so a test can tell a patch from a remount.
const Card = defineComponent({
  props: {
    embedId: { type: String, required: true },
    roomId: { type: String, required: true },
    kind: { type: String, required: true },
    embedRef: { type: String, required: true },
    data: { type: Object, default: null },
  },
  setup(props) {
    seen.mounts += 1;
    seen.props.push({ ...props });
    return () =>
      h("div", { class: "card", "data-embed": props.embedId }, JSON.stringify(props.data));
  },
});

const Throwing: FunctionalComponent = () => {
  throw new Error("card exploded");
};

function registerRenderers(renderers: { kind: string; component: unknown }[]) {
  const bundle: SetupBundle = {
    slots: [],
    actions: [],
    renderers: renderers as never,
    roomRenderers: [],
    catalogs: null,
  };
  panelSlots.commit("poll-plugin", bundle, {
    pluginId: "poll-plugin",
    version: "1.0.0",
    api: {} as never,
    realtime: {} as never,
    t: (key: string) => key,
    locale: ref("en"),
    me: () => null,
    avatarUrl: () => null,
  });
}

function mountBody(props: Record<string, unknown>) {
  return mount(MessageBody, {
    props: props as never,
    global: globalConfig(),
    attachTo: document.body,
  });
}

beforeEach(() => {
  seen.mounts = 0;
  seen.props = [];
  embedData.open(null);
  embedData.open("r1");
  registerRenderers([]);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("MessageBody plugin cards", () => {
  it("renders the matching renderer with the card props and null data at the token position", async () => {
    registerRenderers([{ kind: "poll", component: Card }]);
    const wrapper = mountBody({
      body: "Where should we eat? <plugin:cm3x> Reply by noon.",
      embeds: [embed("cm3x", "poll", "p_81")],
      roomId: "r1",
    });
    await flushPromises();
    expect(wrapper.find(".card").exists()).toBe(true);
    expect(seen.props[0]).toEqual({
      embedId: "cm3x",
      roomId: "r1",
      kind: "poll",
      embedRef: "p_81",
      data: null,
    });
    // Text before and after the card render as before, in order.
    const text = wrapper.text();
    expect(text.indexOf("Where should we eat?")).toBeLessThan(text.indexOf("Reply by noon."));
    expect(wrapper.find(".message-embed-slot .card").exists()).toBe(true);
    wrapper.unmount();
  });

  it("shows the [kind] chip when no renderer matches", async () => {
    const wrapper = mountBody({
      body: "Lunch? <plugin:cm3x>",
      embeds: [embed("cm3x")],
      roomId: "r1",
    });
    await flushPromises();
    expect(wrapper.find(".card").exists()).toBe(false);
    expect(wrapper.text()).toContain("[poll]");
    expect(wrapper.text()).toContain("Lunch?");
    wrapper.unmount();
  });

  it("does not use another plugin's renderer for the same kind", async () => {
    const other = { kind: "poll", component: Card };
    panelSlots.commit(
      "vote-plugin",
      { slots: [], actions: [], renderers: [other as never], roomRenderers: [], catalogs: null },
      {
        pluginId: "vote-plugin",
        version: "1.0.0",
        api: {} as never,
        realtime: {} as never,
        t: (key: string) => key,
        locale: ref("en"),
        me: () => null,
        avatarUrl: () => null,
      },
    );
    const wrapper = mountBody({ body: "<plugin:cm3x>", embeds: [embed("cm3x")], roomId: "r1" });
    await flushPromises();
    // The embed belongs to `poll-plugin`, which has no renderer here.
    expect(wrapper.find(".card").exists()).toBe(false);
    expect(wrapper.text()).toContain("[poll]");
    wrapper.unmount();
    panelSlots.commit(
      "vote-plugin",
      { slots: [], actions: [], renderers: [], roomRenderers: [], catalogs: null },
      {} as never,
    );
  });

  it("falls back to the chip, logs, and leaves other cards alone when a renderer throws", async () => {
    registerRenderers([
      { kind: "poll", component: Throwing },
      { kind: "task", component: Card },
    ]);
    const wrapper = mountBody({
      body: "<plugin:a> and <plugin:b>",
      embeds: [embed("a", "poll"), embed("b", "task")],
      roomId: "r1",
    });
    await flushPromises();
    expect(wrapper.text()).toContain("[poll]");
    expect(wrapper.findAll(".card")).toHaveLength(1);
    expect(wrapper.find(".card").attributes("data-embed")).toBe("b");
    expect(console.error).toHaveBeenCalled();
    wrapper.unmount();
  });

  it("shows [plugin] for a token missing from embeds", async () => {
    registerRenderers([{ kind: "poll", component: Card }]);
    const wrapper = mountBody({ body: "<plugin:gone>", embeds: [], roomId: "r1" });
    await flushPromises();
    expect(wrapper.find(".card").exists()).toBe(false);
    expect(wrapper.text()).toContain("[plugin]");
    wrapper.unmount();
  });

  it("keeps the rest of the body unchanged without any plugin token", async () => {
    const wrapper = mountBody({ body: "plain **bold**", roomId: "r1" });
    await flushPromises();
    expect(wrapper.find("strong").text()).toBe("bold");
    expect(wrapper.find(".message-embed-slot").exists()).toBe(false);
    wrapper.unmount();
  });
});

describe("MessageBody card lifetime", () => {
  const apply = (embedId: string, data: Record<string, number>) =>
    embedData.apply({
      type: "plugin.embed.updated",
      roomId: "r1",
      embedId,
      pluginId: "poll-plugin",
      kind: "poll",
      data,
    });

  it("gives every copy of a card the new data without remounting", async () => {
    registerRenderers([{ kind: "poll", component: Card }]);
    const first = mountBody({ body: "<plugin:cm3x>", embeds: [embed("cm3x")], roomId: "r1" });
    const second = mountBody({
      body: "Again <plugin:cm3x>",
      embeds: [embed("cm3x")],
      roomId: "r1",
    });
    await flushPromises();
    expect(seen.mounts).toBe(2);

    apply("cm3x", { voterCount: 3 });
    await flushPromises();
    expect(seen.mounts).toBe(2);
    expect(first.find(".card").text()).toBe('{"voterCount":3}');
    expect(second.find(".card").text()).toBe('{"voterCount":3}');

    apply("cm3x", { voterCount: 4 });
    await flushPromises();
    expect(seen.mounts).toBe(2);
    expect(first.find(".card").text()).toBe('{"voterCount":4}');
    first.unmount();
    second.unmount();
  });

  it("does not remount when the message is replaced with the same body", async () => {
    registerRenderers([{ kind: "poll", component: Card }]);
    const wrapper = mountBody({
      body: "Lunch? <plugin:cm3x>",
      embeds: [embed("cm3x")],
      mentions: [],
      roomId: "r1",
    });
    await flushPromises();
    expect(seen.mounts).toBe(1);

    // A `message.updated` swaps in new arrays and objects around the same body.
    await wrapper.setProps({ embeds: [embed("cm3x")], mentions: [] });
    await flushPromises();
    expect(seen.mounts).toBe(1);
    expect(wrapper.find(".card").exists()).toBe(true);
    wrapper.unmount();
  });

  it("only touches the card whose data changed", async () => {
    registerRenderers([{ kind: "poll", component: Card }]);
    const wrapper = mountBody({
      body: "<plugin:a> <plugin:b>",
      embeds: [embed("a"), embed("b")],
      roomId: "r1",
    });
    await flushPromises();
    apply("a", { n: 1 });
    await flushPromises();
    const cards = wrapper.findAll(".card");
    expect(cards[0]?.text()).toBe('{"n":1}');
    expect(cards[1]?.text()).toBe("null");
    expect(seen.mounts).toBe(2);
    wrapper.unmount();
  });
});
