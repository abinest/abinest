import { defineComponent } from "vue";

import type { PanelComposerAction, PanelPluginCtx, PanelPluginDefinition } from "../src/index.js";

const icon = defineComponent({ setup: () => () => null });

export const plugin: PanelPluginDefinition = {
  setup(ctx) {
    const typed: PanelPluginCtx = ctx;
    const action: PanelComposerAction = {
      id: "poll",
      label: "poll.create",
      icon,
      roomKinds: ["CHAT"],
      onActivate(activation) {
        activation.insert("embed-1");
      },
    };
    typed.composer.registerAction(action);
  },
};
