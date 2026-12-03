<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

import { useCallStore } from "@/stores/call.store";

const props = defineProps<{ threshold: number; busy: boolean; label: string }>();
const emit = defineEmits<{ commit: [level: number] }>();

// Arrow keys send no pointer events, so the gate is rebuilt once the steps pause.
const KEYBOARD_SETTLE_MS = 250;
// The bar falls back gradually so it stays readable between syllables.
const LEVEL_DECAY_PER_FRAME = 1.5;

const calls = useCallStore();
const level = ref(0);
const draft = ref<number | null>(null);
let dragging = false;
let frame: number | undefined;
let settleTimer: ReturnType<typeof setTimeout> | undefined;

const handle = computed(() => draft.value ?? props.threshold);
const passing = computed(() => level.value >= handle.value);

function commit(): void {
  clearTimeout(settleTimer);
  const next = draft.value;
  draft.value = null;
  if (next !== null && next !== props.threshold) {
    emit("commit", next);
  }
}

function slide(event: Event): void {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) {
    return;
  }
  // Not `disabled` while a change applies: that would drop keyboard focus.
  if (props.busy) {
    input.value = String(handle.value);
    return;
  }
  draft.value = Number(input.value);
  if (!dragging) {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(commit, KEYBOARD_SETTLE_MS);
  }
}

function startDrag(): void {
  dragging = true;
  clearTimeout(settleTimer);
}

function endDrag(): void {
  dragging = false;
  commit();
}

function readLevel(): void {
  const current = calls.readInputLevel() ?? 0;
  level.value = Math.max(current, level.value - LEVEL_DECAY_PER_FRAME);
  frame = requestAnimationFrame(readLevel);
}

onMounted(readLevel);

onBeforeUnmount(() => {
  if (frame !== undefined) {
    cancelAnimationFrame(frame);
  }
  commit();
});
</script>

<template>
  <div class="call-gate">
    <svg class="call-gate-meter" aria-hidden="true">
      <rect class="call-gate-rail" width="100%" height="100%" rx="5" />
      <rect
        class="call-gate-fill"
        :class="passing ? 'call-gate-fill--passing' : 'call-gate-fill--blocked'"
        :width="`${level}%`"
        height="100%"
        rx="5"
      />
    </svg>
    <input
      class="call-gate-input"
      data-setting="gate-level"
      type="range"
      min="0"
      max="100"
      step="1"
      :value="handle"
      :aria-disabled="busy || undefined"
      :aria-label="label"
      @input="slide"
      @pointerdown="startDrag"
      @pointerup="endDrag"
      @pointercancel="endDrag"
    />
  </div>
</template>

<style scoped>
.call-gate {
  position: relative;
  display: flex;
  align-items: center;
  height: 28px;
}

/* Inset by half the 8px handle on each side, so the handle and the level share one scale. */
.call-gate-meter {
  display: block;
  width: calc(100% - 8px);
  height: 10px;
  margin: 0 4px;
}

.call-gate-rail {
  fill: var(--rail-color);
}

.call-gate-fill--passing {
  fill: var(--success-color);
}

.call-gate-fill--blocked {
  fill: var(--text-color-3);
}

.call-gate-input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  border-radius: var(--border-radius);
  appearance: none;
  background: transparent;
  cursor: ew-resize;
  touch-action: none;
}

.call-gate-input:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}

.call-gate-input::-webkit-slider-runnable-track {
  height: 28px;
  background: transparent;
}

.call-gate-input::-webkit-slider-thumb {
  box-sizing: border-box;
  width: 8px;
  height: 24px;
  margin-top: 2px;
  border: 1px solid var(--popover-color);
  border-radius: 4px;
  appearance: none;
  background: var(--text-color-1);
}

.call-gate-input::-moz-range-track {
  background: transparent;
}

.call-gate-input::-moz-range-thumb {
  box-sizing: border-box;
  width: 8px;
  height: 24px;
  border: 1px solid var(--popover-color);
  border-radius: 4px;
  background: var(--text-color-1);
}
</style>
