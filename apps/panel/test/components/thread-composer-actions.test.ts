import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref, type FunctionalComponent } from "vue";

import { globalConfig } from "./helpers";

import ThreadComposer from "@/components/rooms/ThreadComposer.vue";
import { panelSlots } from "@/lib/panel-plugin-registry";

vi.mock("@/api/files.api", () => ({ ensureFilesAvailable: () => Promise.resolve(false) }));

const Icon: FunctionalComponent = () => h("i");

describe("ThreadComposer", () => {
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
        catalogs: null,
      },
      {
        pluginId: "poll",
        version: "1.0.0",
        api: {} as never,
        t: (key: string) => key,
        locale: ref("en"),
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
