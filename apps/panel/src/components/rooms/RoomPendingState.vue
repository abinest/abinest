<script setup lang="ts">
import { useMediaQuery } from "@vueuse/core";
import { NCard, NFlex, NSkeleton } from "naive-ui";
import { computed } from "vue";
import { useI18n } from "vue-i18n";

type PendingVariant = "room" | "stream" | "threads" | "replies";
type AuthorWidth = "wide" | "mid" | "short";
type LineWidth = "long" | "mid" | "short";

const props = withDefaults(
  defineProps<{
    variant?: PendingVariant;
  }>(),
  { variant: "room" },
);

const { t } = useI18n();
const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
const animated = computed(() => !reduceMotion.value);

const showHeader = computed(() => props.variant === "room");
const showComposer = computed(() => props.variant === "room");
const showStream = computed(() => props.variant === "room" || props.variant === "stream");
const showThreads = computed(() => props.variant === "threads");
const showReplies = computed(() => props.variant === "replies");

const streamGroups: readonly { author: AuthorWidth; lines: readonly LineWidth[] }[] = [
  { author: "wide", lines: ["long", "mid"] },
  { author: "mid", lines: ["mid"] },
  { author: "short", lines: ["long", "short"] },
  { author: "wide", lines: ["mid"] },
];

const threadCards: readonly {
  author: AuthorWidth;
  title: LineWidth;
  body: LineWidth;
}[] = [
  { author: "wide", title: "long", body: "mid" },
  { author: "mid", title: "mid", body: "long" },
  { author: "short", title: "long", body: "short" },
];

const replyRows: readonly { author: AuthorWidth; body: LineWidth }[] = [
  { author: "mid", body: "long" },
  { author: "short", body: "mid" },
];

function authorClass(width: AuthorWidth): string {
  return `room-pending-author room-pending-author--${width}`;
}

function lineClass(width: LineWidth): string {
  return `room-pending-line room-pending-line--${width}`;
}
</script>

<template>
  <div
    class="room-pending"
    :class="`room-pending--${variant}`"
    role="status"
    aria-busy="true"
    :aria-label="t('common.loading')"
  >
    <div class="room-pending-visual" aria-hidden="true">
      <header v-if="showHeader" class="room-pending-header">
        <NSkeleton circle :width="28" :height="28" :animated="animated" />
        <div class="room-pending-header-copy">
          <div class="room-pending-heading">
            <NSkeleton text :animated="animated" class="room-pending-title" />
            <NSkeleton round :animated="animated" class="room-pending-tag" />
          </div>
        </div>
        <NFlex class="room-pending-actions" align="center" :size="6" :wrap="false">
          <NSkeleton circle :width="16" :height="16" :animated="animated" />
          <span class="room-pending-people">
            <NSkeleton text :animated="animated" class="room-pending-people-count" />
          </span>
        </NFlex>
      </header>

      <div v-if="showStream" class="room-pending-stream">
        <NFlex
          v-for="(group, groupIndex) in streamGroups"
          :key="groupIndex"
          class="room-pending-cluster"
          :class="{ 'room-pending-cluster--separated': groupIndex > 0 }"
          vertical
          :size="4"
        >
          <NFlex align="start" :size="10" :wrap="false">
            <NSkeleton circle :width="32" :height="32" :animated="animated" />
            <NFlex class="room-pending-copy" vertical :size="2">
              <NFlex class="room-pending-headline" align="center" :size="8" :wrap="false">
                <NSkeleton text :animated="animated" :class="authorClass(group.author)" />
                <NSkeleton text :animated="animated" class="room-pending-time" />
              </NFlex>
              <NSkeleton text :animated="animated" :class="lineClass(group.lines[0] ?? 'mid')" />
            </NFlex>
          </NFlex>
          <NFlex
            v-for="(line, lineIndex) in group.lines.slice(1)"
            :key="lineIndex"
            align="start"
            :size="10"
            :wrap="false"
          >
            <div class="room-pending-avatar-gap" />
            <div class="room-pending-copy">
              <NSkeleton text :animated="animated" :class="lineClass(line)" />
            </div>
          </NFlex>
        </NFlex>
      </div>

      <NFlex v-else-if="showThreads" vertical :size="16">
        <NCard v-for="(card, cardIndex) in threadCards" :key="cardIndex" size="small">
          <NFlex vertical :size="8">
            <NFlex align="center" :size="10" :wrap="false">
              <NSkeleton circle :width="32" :height="32" :animated="animated" />
              <NFlex class="room-pending-copy" align="center" :size="8" :wrap="false">
                <NSkeleton text :animated="animated" :class="authorClass(card.author)" />
                <NSkeleton text :animated="animated" class="room-pending-time" />
              </NFlex>
            </NFlex>
            <NSkeleton text :animated="animated" :class="lineClass(card.title)" />
            <NSkeleton text :animated="animated" :class="lineClass(card.body)" />
          </NFlex>
        </NCard>
      </NFlex>

      <NFlex v-else-if="showReplies" vertical :size="8">
        <NFlex
          v-for="(row, rowIndex) in replyRows"
          :key="rowIndex"
          align="start"
          :size="10"
          :wrap="false"
        >
          <NSkeleton circle :width="24" :height="24" :animated="animated" />
          <NFlex class="room-pending-copy" vertical :size="2">
            <NFlex class="room-pending-headline" align="center" :size="8" :wrap="false">
              <NSkeleton text :animated="animated" :class="authorClass(row.author)" />
              <NSkeleton text :animated="animated" class="room-pending-time" />
            </NFlex>
            <NSkeleton text :animated="animated" :class="lineClass(row.body)" />
          </NFlex>
        </NFlex>
      </NFlex>

      <div v-if="showComposer" class="room-pending-composer">
        <div class="room-pending-editor">
          <NSkeleton text :animated="animated" class="room-pending-placeholder" />
        </div>
        <div class="room-pending-toolbar">
          <NFlex align="center" :size="2">
            <NSkeleton
              v-for="n in 5"
              :key="n"
              :sharp="false"
              :animated="animated"
              class="room-pending-tool"
            />
          </NFlex>
          <NSkeleton :sharp="false" :animated="animated" class="room-pending-send" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.room-pending,
.room-pending-visual {
  display: flex;
  flex-direction: column;
  min-width: 0;
  pointer-events: none;
}

.room-pending--room,
.room-pending--room .room-pending-visual {
  flex: 1 1 auto;
  min-height: 0;
  gap: 8px;
}

.room-pending--stream,
.room-pending--stream .room-pending-visual,
.room-pending--threads,
.room-pending--threads .room-pending-visual,
.room-pending--replies,
.room-pending--replies .room-pending-visual {
  width: 100%;
}

.room-pending-header {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 10px;
  min-width: 0;
  min-height: 40px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--n-border-color);
}

.room-pending-header-copy {
  flex: 1 1 auto;
  min-width: 0;
}

.room-pending-heading,
.room-pending-actions {
  display: flex;
  align-items: center;
  min-width: 0;
}

.room-pending-heading {
  gap: 8px;
}

.room-pending-actions {
  flex: 0 0 auto;
  margin-left: auto;
}

.room-pending-stream {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  justify-content: flex-end;
  gap: 4px;
  min-height: 0;
  overflow: hidden;
}

.room-pending--stream .room-pending-stream {
  flex: 0 0 auto;
  overflow: visible;
}

.room-pending-cluster--separated {
  margin-top: 12px;
}

.room-pending-headline {
  min-width: 0;
}

.room-pending-copy {
  flex: 1 1 auto;
  min-width: 0;
}

.room-pending-avatar-gap {
  width: 32px;
  flex-shrink: 0;
}

.room-pending-title {
  width: 11rem;
  max-width: 52%;
}

.room-pending-tag {
  width: 3.25rem;
  height: 1.25rem;
  flex-shrink: 0;
}

.room-pending-people {
  display: flex;
  flex-shrink: 0;
}

.room-pending-people-count {
  width: 3.5rem;
}

.room-pending-author {
  flex-shrink: 0;
  max-width: 42%;
}

.room-pending-author--wide {
  width: 7.5rem;
}

.room-pending-author--mid {
  width: 5.5rem;
}

.room-pending-author--short {
  width: 4.25rem;
}

.room-pending-time {
  width: 2.5rem;
  flex-shrink: 0;
}

.room-pending-line {
  max-width: 100%;
}

.room-pending-line--long {
  width: 74%;
}

.room-pending-line--mid {
  width: 52%;
}

.room-pending-line--short {
  width: 34%;
}

.room-pending-composer {
  flex-shrink: 0;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, currentColor 18%, transparent);
  border-radius: 8px;
}

.room-pending-editor {
  min-width: 0;
  min-height: 1.5rem;
  padding: 8px 12px;
}

.room-pending-placeholder {
  width: 28%;
}

.room-pending-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 28px;
  padding: 2px 8px;
  border-top: 1px solid color-mix(in srgb, currentColor 12%, transparent);
}

.room-pending-tool {
  width: 16px;
  height: 16px;
}

.room-pending-send {
  width: 3.75rem;
  height: 1.5rem;
}

@media (max-width: 640px) {
  .room-pending-people {
    display: none;
  }

  .room-pending-title {
    width: 8.5rem;
  }
}
</style>
