<script setup lang="ts">
import { type MessageEmbed, type MessageMentionView } from "@abinest/contracts";
import { NTag } from "naive-ui";
import {
  computed,
  getCurrentInstance,
  h,
  nextTick,
  onBeforeUnmount,
  ref,
  render,
  watch,
  type AppContext,
  type ComponentInternalInstance,
  type VNode,
} from "vue";

import PersonHotspot from "@/components/person/PersonHotspot.vue";
import EmbedContent from "@/components/rooms/EmbedContent.vue";
import {
  renderMessageBody,
  type MessageMentionMeta,
} from "@/components/rooms/renderMessageMarkdown";

const props = withDefaults(
  defineProps<{
    body: string;
    mentions?: MessageMentionView[];
    /** Cards the body's plugin tokens point at. */
    embeds?: MessageEmbed[];
    /** Needed to draw cards; without it plugin tokens show as chips. */
    roomId?: string | null;
  }>(),
  {
    mentions: () => [],
    embeds: () => [],
    roomId: null,
  },
);

const host = getCurrentInstance();
const root = ref<HTMLElement | null>(null);
const mentionByUserId = computed(() => {
  const map = new Map<string, MessageMentionView>();
  for (const mention of props.mentions) {
    map.set(mention.userId, mention);
  }
  return map;
});
const labelByUserId = computed(() => {
  const map = new Map<string, string>();
  for (const mention of props.mentions) {
    map.set(mention.userId, mention.label);
  }
  return map;
});
const embedById = computed(() => new Map(props.embeds.map((embed) => [embed.id, embed])));
const rendered = computed(() =>
  renderMessageBody(props.body, labelByUserId.value, embedById.value),
);
const html = computed(() => rendered.value.html);
const mountedHosts = new Set<HTMLElement>();
// The slot elements only change when the html does, so cards survive a cache replacement.
let mountedHtml = "";

function hostProvides(instance: ComponentInternalInstance): AppContext["provides"] {
  return (instance as ComponentInternalInstance & { provides: AppContext["provides"] }).provides;
}

function renderInto(el: Element, vnode: VNode | null): void {
  if (vnode && host) {
    // `render()` starts a new tree. Inherit the host app and ancestor
    // provides so PersonHotspot can use i18n, Pinia, router, and Naive UI.
    vnode.appContext = { ...host.appContext, provides: hostProvides(host) };
  }
  render(vnode, el);
}

function unmountAll(): void {
  for (const el of mountedHosts) {
    renderInto(el, null);
  }
  mountedHosts.clear();
}

async function mountMentionTags(): Promise<void> {
  if (html.value !== mountedHtml) {
    unmountAll();
    mountedHtml = html.value;
  }

  await nextTick();
  const container = root.value;
  if (!container || html.value.length === 0) {
    return;
  }

  const mentions = rendered.value.mentions;
  container.querySelectorAll<HTMLElement>("[data-message-token]").forEach((el) => {
    const index = Number(el.dataset.messageToken);
    if (!Number.isFinite(index)) {
      return;
    }
    const mention = mentions[index];
    if (!mention) {
      return;
    }
    // Same slot, same vnode type: Vue patches the mounted tag or card instead of remounting it.
    renderInto(el, createMentionTag(mention));
    mountedHosts.add(el);
  });
}

function createMentionTag(mention: MessageMentionMeta) {
  if (mention.kind === "EMBED") {
    if (mention.embed && props.roomId) {
      return h(EmbedContent, { embed: mention.embed, roomId: props.roomId });
    }
    return h(
      NTag,
      { size: "small", round: true, bordered: false },
      { default: () => mention.label },
    );
  }
  if (mention.kind === "COMMAND") {
    return h(
      NTag,
      { size: "small", round: true, bordered: false, type: "info" },
      { default: () => mention.label },
    );
  }
  const label = mention.label.startsWith("@") ? mention.label : `@${mention.label}`;
  const tag = h(
    NTag,
    {
      size: "small",
      round: true,
      bordered: false,
      type: mention.kind === "EVERYONE" ? "warning" : "primary",
    },
    { default: () => label },
  );
  if (mention.kind !== "USER" || !mention.userId) {
    return tag;
  }
  const identity = mentionByUserId.value.get(mention.userId);
  if (!identity) {
    return tag;
  }
  return h(
    PersonHotspot,
    {
      person: {
        id: identity.userId,
        email: identity.email,
        name: identity.name,
        avatarUpdatedAt: identity.avatarUpdatedAt,
      },
    },
    { default: () => tag },
  );
}

watch(
  [html, () => rendered.value.mentions, mentionByUserId, () => props.roomId],
  () => {
    void mountMentionTags();
  },
  { flush: "post", immediate: true },
);

onBeforeUnmount(unmountAll);
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- renderMessageBody sanitizes this HTML; mentions mount as NTag. -->
  <div v-if="html" ref="root" class="message-markdown" v-html="html"></div>
</template>

<style scoped>
.message-markdown {
  min-width: 0;
  overflow-wrap: anywhere;
}

.message-markdown :deep(p) {
  margin: 0;
}

.message-markdown :deep(ul),
.message-markdown :deep(ol) {
  margin: 0;
  padding-left: 1.25rem;
}

.message-markdown :deep(a) {
  color: inherit;
}

.message-markdown :deep(.message-embed-slot) {
  display: block;
  margin: 4px 0;
}

.message-markdown :deep(.message-mention-slot) {
  display: inline-flex;
  vertical-align: middle;
  margin: 0 0.15em;
}
</style>
