import { mount, flushPromises } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { defineComponent, h, nextTick, ref, type FunctionalComponent } from "vue";

import { globalConfig } from "./helpers";

import RichMessageField from "@/components/rooms/RichMessageField.vue";

const Icon =
  (name: string): FunctionalComponent =>
  () =>
    h("i", { "data-icon": name });

function mountField(props: Record<string, unknown> = {}, model = "") {
  const body = ref(model);
  const Host = defineComponent({
    setup: () => () =>
      h(RichMessageField, {
        density: "compact",
        roomId: "r1",
        modelValue: body.value,
        "onUpdate:modelValue": (value: string) => {
          body.value = value;
        },
        ...props,
        ref: "field",
      }),
  });
  const wrapper = mount(Host, { global: globalConfig(), attachTo: document.body });
  return { wrapper, body };
}

const actionButtons = (wrapper: ReturnType<typeof mount>) =>
  wrapper.findAll(".rich-message-plugin-action");

describe("RichMessageField plugin actions", () => {
  const actions = [
    { key: "alpha/one", label: "First", icon: Icon("one") },
    { key: "beta/two", label: "Second", icon: Icon("two") },
  ];

  it("renders one labelled control per action, in order, after the attach control", async () => {
    const { wrapper } = mountField({ actions, attachmentsEnabled: true });
    await flushPromises();
    const buttons = actionButtons(wrapper);
    expect(buttons.map((b) => b.attributes("aria-label"))).toEqual(["First", "Second"]);
    expect(buttons.map((b) => b.attributes("title"))).toEqual(["First", "Second"]);
    expect(buttons[0]?.find("[data-icon=one]").exists()).toBe(true);

    const row = wrapper.find(".rich-message-formats");
    const labels = row.findAll("button").map((b) => b.attributes("aria-label"));
    expect(labels.slice(-3)).toEqual(["Attach file", "First", "Second"]);
    wrapper.unmount();
  });

  it("emits the action key when a control is activated", async () => {
    const { wrapper } = mountField({ actions });
    await flushPromises();
    await actionButtons(wrapper)[1]?.trigger("click");
    const field = wrapper.findComponent(RichMessageField);
    expect(field.emitted("action")).toEqual([["beta/two"]]);
    wrapper.unmount();
  });

  it("disables every control with the field and does not emit", async () => {
    const { wrapper } = mountField({ actions, disabled: true });
    await flushPromises();
    for (const button of actionButtons(wrapper)) {
      expect(button.attributes("disabled")).toBeDefined();
      await button.trigger("click");
    }
    expect(wrapper.findComponent(RichMessageField).emitted("action")).toBeUndefined();
    wrapper.unmount();
  });

  it("adds no markup when the list is empty", async () => {
    const { wrapper } = mountField({ actions: [] });
    const { wrapper: baseline } = mountField();
    await flushPromises();
    expect(actionButtons(wrapper)).toHaveLength(0);
    expect(wrapper.find(".rich-message-formats").html()).toBe(
      baseline.find(".rich-message-formats").html(),
    );
    wrapper.unmount();
    baseline.unmount();
  });
});

describe("RichMessageField plugin chips", () => {
  interface Field {
    insertPluginEmbed(id: string): boolean;
  }
  const field = (wrapper: ReturnType<typeof mount>) =>
    wrapper.findComponent(RichMessageField).vm as unknown as Field;

  it("parses stored plugin tokens into labelled chips and serializes them back", async () => {
    const { wrapper, body } = mountField(
      { embedKinds: { cm3x: "poll" } },
      "Where? <plugin:cm3x> and <plugin:zzz>",
    );
    await flushPromises();
    const chips = wrapper.findAll(".message-plugin-embed");
    expect(chips.map((c) => c.text())).toEqual(["[poll]", "[plugin]"]);
    expect(wrapper.findComponent(RichMessageField).props("modelValue")).toBe(body.value);
    expect(body.value).toBe("Where? <plugin:cm3x> and <plugin:zzz>");
    wrapper.unmount();
  });

  it("round-trips a chip through an edit of the surrounding text", async () => {
    const { wrapper, body } = mountField({ embedKinds: { cm3x: "poll" } }, "Hi <plugin:cm3x>");
    await flushPromises();
    const editor = wrapper.find(".ProseMirror");
    expect(editor.exists()).toBe(true);
    body.value = "Hello <plugin:cm3x>";
    await nextTick();
    await flushPromises();
    expect(wrapper.findAll(".message-plugin-embed").map((c) => c.text())).toEqual(["[poll]"]);
    wrapper.unmount();
  });

  it("inserts at the end of the draft when the editor was never focused", async () => {
    const { wrapper, body } = mountField({ embedKinds: { cm3x: "poll" } }, "Where should we eat?");
    await flushPromises();
    expect(field(wrapper).insertPluginEmbed("cm3x")).toBe(true);
    await flushPromises();
    expect(body.value.trim()).toBe("Where should we eat? <plugin:cm3x>");
    expect(wrapper.findAll(".message-plugin-embed").map((c) => c.text())).toEqual(["[poll]"]);
    wrapper.unmount();
  });

  it("inserts at the caret once the editor has been focused", async () => {
    const { wrapper, body } = mountField({ embedKinds: { cm3x: "poll" } }, "Where should we eat?");
    await flushPromises();
    wrapper.find(".ProseMirror").element.dispatchEvent(new FocusEvent("focus"));
    expect(field(wrapper).insertPluginEmbed("cm3x")).toBe(true);
    await flushPromises();
    expect(body.value.startsWith("<plugin:cm3x>")).toBe(true);
    expect(body.value).toContain("Where should we eat?");
    wrapper.unmount();
  });

  it("refuses an id that breaks the token grammar", async () => {
    const { wrapper, body } = mountField({}, "draft");
    await flushPromises();
    expect(field(wrapper).insertPluginEmbed("bad id")).toBe(false);
    expect(body.value).toBe("draft");
    wrapper.unmount();
  });
});
