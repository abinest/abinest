import { defineComponent, type PropType } from "vue";

import { usePluginI18n } from "../src/plugin-i18n.js";

import type { PanelPluginCtx } from "../src/types.js";

declare const ctx: PanelPluginCtx;

const _en = { card: { vote: "Vote", count: "{n} votes" }, title: "Polls" } as const;

const { t } = usePluginI18n<typeof _en>();
t("card.vote");
t("card.count", { n: 3 });
t("title");
// @ts-expect-error unknown key
t("card.nope");
// @ts-expect-error a branch is not a key
t("card");

// An untyped catalog accepts any key.
usePluginI18n().t("anything.goes");

const renderer = defineComponent({
  props: {
    embedId: { type: String, required: true },
    roomId: { type: String, required: true },
    kind: String,
    embedRef: String,
    data: { type: Object as PropType<Record<string, unknown> | null>, required: true },
  },
  setup: () => () => null,
});
ctx.embeds.registerRenderer({ kind: "poll", component: renderer });

const wrongEmbedId = defineComponent({
  props: { embedId: { type: Number, required: true } },
  setup: () => () => null,
});
// @ts-expect-error embedId must accept a string
ctx.embeds.registerRenderer({ kind: "poll", component: wrongEmbedId });

const needsUnknownProp = defineComponent({
  props: { embedId: { type: String, required: true }, extra: { type: String, required: true } },
  setup: () => () => null,
});
// @ts-expect-error the host does not pass `extra`
ctx.embeds.registerRenderer({ kind: "poll", component: needsUnknownProp });

const icon = defineComponent({ setup: () => () => null });
ctx.composer.registerAction({
  id: "create-poll",
  label: "action.create",
  icon,
  roomKinds: ["CHAT", "GROUP"],
  onActivate: ({ roomId, insert, signal, t }) => {
    void roomId;
    void t;
    signal.addEventListener("abort", () => undefined);
    insert("cm3x");
  },
});

ctx.composer.registerAction({
  id: "create-poll",
  label: "action.create",
  icon,
  // @ts-expect-error PRIVATE rooms have no embeds
  roomKinds: ["PRIVATE"],
  onActivate: () => undefined,
});

// @ts-expect-error an action needs a handler
ctx.composer.registerAction({ id: "x", label: "x", icon, roomKinds: ["CHAT"] });
