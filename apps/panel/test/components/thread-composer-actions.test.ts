import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref, type FunctionalComponent } from "vue";

import { globalConfig } from "./helpers";

import { http } from "@/api/http";
import ThreadComposer from "@/components/rooms/ThreadComposer.vue";
import { panelSlots } from "@/lib/panel-plugin-registry";

const Icon: FunctionalComponent = () => h("i");

describe("ThreadComposer", () => {
  it("offers the attach control without asking the API about file routes", async () => {
    const get = vi.spyOn(http, "get");
    const wrapper = mount(ThreadComposer, {
      props: { title: "", body: "", roomId: "r1" },
      global: globalConfig(),
      attachTo: document.body,
    });
    await flushPromises();
    expect(wrapper.find('[aria-label="Attach file"]').exists()).toBe(true);
    expect(get).not.toHaveBeenCalledWith(expect.stringContaining("/files"), expect.anything());
    wrapper.unmount();
    get.mockRestore();
  });

  it("renders no plugin action controls while an action is registered for every room kind", async () => {
    panelSlots.commit(
      "poll",
      {
        slots: [],
        actions: [
          {
            id: "create-poll",
            label: "label.key",
            icon: Icon,
            roomKinds: ["CHAT", "GROUP"],
            onActivate: () => undefined,
          } as never,
        ],
        renderers: [],
        roomRenderers: [],
        catalogs: null,
      },
      {
        pluginId: "poll",
        version: "1.0.0",
        api: {} as never,
        realtime: {} as never,
        t: (key: string) => key,
        locale: ref("en"),
        me: () => null,
        avatarUrl: () => null,
        navigation: {} as never,
      },
    );
    expect(panelSlots.composerActions()).toHaveLength(1);

    const title = ref("");
    const body = ref("");
    const Host = defineComponent({
      setup: () => () =>
        h(ThreadComposer, {
          title: title.value,
          body: body.value,
          roomId: "r1",
        }),
    });
    const wrapper = mount(Host, { global: globalConfig(), attachTo: document.body });
    await flushPromises();
    expect(wrapper.find(".rich-message-field").exists()).toBe(true);
    expect(wrapper.findAll(".rich-message-plugin-action")).toHaveLength(0);
    wrapper.unmount();
  });
});
