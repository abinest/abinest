import { type PanelComposerActivation } from "@abinest/plugin-sdk-panel";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { h, nextTick, ref, type FunctionalComponent } from "vue";

import { globalConfig } from "./helpers";

import { http } from "@/api/http";
import MessageComposer from "@/components/rooms/MessageComposer.vue";
import { panelSlots, type SetupBundle } from "@/lib/panel-plugin-registry";

type Handler = (activation: PanelComposerActivation) => void | Promise<void>;

const Icon: FunctionalComponent = () => h("i", { class: "fake-icon" });

function register(
  pluginId: string,
  id: string,
  roomKinds: string[],
  onActivate: Handler = () => undefined,
) {
  const bundle: SetupBundle = {
    slots: [],
    actions: [{ id, label: "label.key", icon: Icon, roomKinds, onActivate } as never],
    renderers: [],
    roomRenderers: [],
    catalogs: null,
  };
  const dict: Record<string, string> = { "label.key": `${pluginId} action` };
  panelSlots.commit(pluginId, bundle, {
    pluginId,
    version: "1.0.0",
    api: {} as never,
    realtime: {} as never,
    t: (key: string) => dict[key] ?? key,
    locale: ref("en"),
    me: () => null,
    avatarUrl: () => null,
    navigation: {} as never,
  });
}

function mountComposer(props: Record<string, unknown> = {}) {
  const body = ref("");
  const roomId = ref("r1");
  const Host: FunctionalComponent = () =>
    h(MessageComposer, {
      body: body.value,
      "onUpdate:body": (value: string) => {
        body.value = value;
      },
      roomId: roomId.value,
      roomKind: "CHAT",
      submitLabel: "Send",
      ...props,
    });
  const wrapper = mount(Host, { global: globalConfig(), attachTo: document.body });
  return { wrapper, body, roomId };
}

const controls = (wrapper: VueWrapper) => wrapper.findAll(".rich-message-plugin-action");
async function activate(wrapper: VueWrapper) {
  await controls(wrapper)[0]?.trigger("click");
  await flushPromises();
}

beforeEach(() => {
  // A fresh registry state per test: the committed plugin entries are replaced by id.
  panelSlots.commit(
    "poll",
    { slots: [], actions: [], renderers: [], roomRenderers: [], catalogs: null },
    {} as never,
  );
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("MessageComposer attach control", () => {
  it("is offered outside edit mode without asking the API about file routes", async () => {
    const get = vi.spyOn(http, "get");
    const { wrapper } = mountComposer();
    await flushPromises();
    expect(wrapper.find('[aria-label="Attach file"]').exists()).toBe(true);
    expect(get).not.toHaveBeenCalledWith(expect.stringContaining("/files"), expect.anything());
    wrapper.unmount();
  });

  it("is hidden in edit mode", async () => {
    const { wrapper } = mountComposer({ editingPreview: "old text" });
    await flushPromises();
    expect(wrapper.find('[aria-label="Attach file"]').exists()).toBe(false);
    wrapper.unmount();
  });
});

describe("MessageComposer plugin actions", () => {
  it("shows a control for an action whose room kinds include the room kind", async () => {
    register("poll", "create-poll", ["CHAT", "GROUP"]);
    const { wrapper } = mountComposer({ roomKind: "CHAT" });
    await flushPromises();
    expect(controls(wrapper).map((c) => c.attributes("aria-label"))).toEqual(["poll action"]);
    wrapper.unmount();
  });

  it("shows nothing for a room kind the action does not list, or without a room kind", async () => {
    register("poll", "create-poll", ["GROUP"]);
    const chat = mountComposer({ roomKind: "CHAT" });
    const none = mountComposer({ roomKind: null });
    const priv = mountComposer({ roomKind: "PRIVATE" });
    await flushPromises();
    expect(controls(chat.wrapper)).toHaveLength(0);
    expect(controls(none.wrapper)).toHaveLength(0);
    expect(controls(priv.wrapper)).toHaveLength(0);
    for (const m of [chat, none, priv]) m.wrapper.unmount();
  });

  it("hides the controls in edit mode", async () => {
    register("poll", "create-poll", ["CHAT"]);
    const { wrapper } = mountComposer({ editingPreview: "old text" });
    await flushPromises();
    expect(controls(wrapper)).toHaveLength(0);
    wrapper.unmount();
  });

  it("disables the control for a disabled composer and does not call the handler", async () => {
    const onActivate = vi.fn();
    register("poll", "create-poll", ["CHAT"], onActivate);
    const { wrapper } = mountComposer({ disabled: true });
    await flushPromises();
    expect(controls(wrapper)[0]?.attributes("disabled")).toBeDefined();
    await activate(wrapper);
    expect(onActivate).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  it("calls the handler once with the plugin context, the room, insert and a live signal", async () => {
    const onActivate = vi.fn();
    register("poll", "create-poll", ["CHAT"], onActivate);
    const { wrapper } = mountComposer();
    await flushPromises();
    await activate(wrapper);
    expect(onActivate).toHaveBeenCalledTimes(1);
    const activation = onActivate.mock.calls[0]?.[0] as PanelComposerActivation;
    expect(activation.roomId).toBe("r1");
    expect(activation.roomKind).toBe("CHAT");
    expect(activation.pluginId).toBe("poll");
    expect(activation.t("label.key")).toBe("poll action");
    expect(activation.locale.value).toBe("en");
    expect(typeof activation.insert).toBe("function");
    expect(activation.signal.aborted).toBe(false);
    // The host draws nothing of its own.
    expect(document.body.querySelector(".n-modal")).toBeNull();
    wrapper.unmount();
  });

  it("leaves the draft alone until insert is called", async () => {
    register("poll", "create-poll", ["CHAT"]);
    const { wrapper, body } = mountComposer();
    body.value = "Where should we eat?";
    await flushPromises();
    await activate(wrapper);
    expect(body.value).toBe("Where should we eat?");
    wrapper.unmount();
  });

  it("insert puts a chip at the end of the draft, returns true and sends nothing", async () => {
    let insert: PanelComposerActivation["insert"] | undefined;
    register("poll", "create-poll", ["CHAT"], (activation) => {
      insert = activation.insert;
    });
    const { wrapper, body } = mountComposer();
    body.value = "Where should we eat?";
    await flushPromises();
    await activate(wrapper);
    expect(insert?.("cm3x")).toBe(true);
    await flushPromises();
    expect(body.value.trim()).toBe("Where should we eat? <plugin:cm3x>");
    expect(wrapper.findComponent(MessageComposer).emitted("submit")).toBeUndefined();
    expect(wrapper.findAll(".message-plugin-embed")).toHaveLength(1);
    wrapper.unmount();
  });

  it("ignores and logs an id that breaks the token grammar", async () => {
    let insert: PanelComposerActivation["insert"] | undefined;
    register("poll", "create-poll", ["CHAT"], (activation) => {
      insert = activation.insert;
    });
    const { wrapper, body } = mountComposer();
    body.value = "draft";
    await flushPromises();
    await activate(wrapper);
    expect(insert?.("bad id")).toBe(false);
    await flushPromises();
    expect(body.value).toBe("draft");
    expect(console.error).toHaveBeenCalled();
    wrapper.unmount();
  });

  it("aborts the signal on a room switch and ignores a later insert", async () => {
    let activation: PanelComposerActivation | undefined;
    register("poll", "create-poll", ["CHAT"], (a) => {
      activation = a;
    });
    const { wrapper, body, roomId } = mountComposer();
    body.value = "draft";
    await flushPromises();
    await activate(wrapper);
    expect(activation?.signal.aborted).toBe(false);
    roomId.value = "r2";
    await flushPromises();
    expect(activation?.signal.aborted).toBe(true);
    expect(activation?.insert("cm3x")).toBe(false);
    expect(body.value).toBe("draft");
    wrapper.unmount();
  });

  it("aborts the signal when the composer unmounts", async () => {
    let activation: PanelComposerActivation | undefined;
    register("poll", "create-poll", ["CHAT"], (a) => {
      activation = a;
    });
    const { wrapper } = mountComposer();
    await flushPromises();
    await activate(wrapper);
    wrapper.unmount();
    expect(activation?.signal.aborted).toBe(true);
  });

  it("logs a throwing handler and keeps the composer usable", async () => {
    register("poll", "create-poll", ["CHAT"], () => {
      throw new Error("handler exploded");
    });
    const { wrapper, body } = mountComposer();
    await flushPromises();
    await activate(wrapper);
    expect(console.error).toHaveBeenCalled();
    body.value = "still typing";
    await nextTick();
    expect(wrapper.findComponent(MessageComposer).props("body")).toBe("still typing");
    wrapper.unmount();
  });

  it("logs a rejecting handler and keeps the composer usable", async () => {
    register("poll", "create-poll", ["CHAT"], () => Promise.reject(new Error("rejected")));
    const { wrapper, body } = mountComposer();
    await flushPromises();
    await activate(wrapper);
    expect(console.error).toHaveBeenCalled();
    body.value = "still typing";
    await nextTick();
    expect(wrapper.findComponent(MessageComposer).props("body")).toBe("still typing");
    wrapper.unmount();
  });
});
