<script setup lang="ts">
import { SlidersHorizontalIcon, TriangleAlertIcon } from "@lucide/vue";
import { NButton, NIcon, useMessage } from "naive-ui";
import { computed, onBeforeUnmount, ref, useId, watch } from "vue";
import { useI18n } from "vue-i18n";

import CallGateTrack from "@/components/call/CallGateTrack.vue";
import { useCallError } from "@/composables/useCallError";
import { type CallAudioSettings, gateLevelOf } from "@/lib/call-devices";
import { useCallStore } from "@/stores/call.store";

const GATE_MODES = ["auto", "manual"] as const;

const { t } = useI18n();
const message = useMessage();
const calls = useCallStore();
const { callErrorMessage } = useCallError();

const open = ref(false);
const root = ref<HTMLElement | null>(null);
const panelId = useId();
const suppressionId = useId();
const gateId = useId();
const modeName = useId();

const settings = computed(() => calls.audioSettings);
const unavailable = computed(() => calls.processing === "unavailable");
const busy = computed(() => calls.audioSettingsChanging);
const gateDisabled = computed(() => unavailable.value || !settings.value.noiseSuppression);
const gateOn = computed(() => !gateDisabled.value && settings.value.noiseGate);
const manual = computed(() => gateOn.value && settings.value.gateMode === "manual");

async function update(patch: Partial<CallAudioSettings>): Promise<void> {
  if (busy.value) {
    return;
  }
  try {
    await calls.updateAudioSettings(patch);
  } catch (error) {
    message.error(callErrorMessage(error));
  }
}

function holdWhileBusy(event: Event): void {
  if (busy.value) {
    event.preventDefault();
  }
}

function closeOnOutsidePress(event: Event): void {
  if (event.target instanceof Node && !root.value?.contains(event.target)) {
    open.value = false;
  }
}

function closeOnEscape(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    open.value = false;
    root.value?.querySelector<HTMLElement>("[data-action='audio-settings']")?.focus();
  }
}

function stopListening(): void {
  document.removeEventListener("pointerdown", closeOnOutsidePress, true);
  document.removeEventListener("keydown", closeOnEscape);
}

watch(open, (isOpen) => {
  stopListening();
  if (isOpen) {
    // Capture phase: a press handled and stopped elsewhere still has to close the panel.
    document.addEventListener("pointerdown", closeOnOutsidePress, true);
    document.addEventListener("keydown", closeOnEscape);
  }
});

onBeforeUnmount(stopListening);
</script>

<template>
  <div ref="root" class="call-audio">
    <NButton
      data-action="audio-settings"
      class="call-control"
      circle
      size="large"
      secondary
      :aria-label="t('calls.audio.label')"
      :title="t('calls.audio.label')"
      aria-haspopup="dialog"
      :aria-expanded="open"
      :aria-controls="open ? panelId : undefined"
      @click="open = !open"
    >
      <template #icon>
        <NIcon :size="22"><SlidersHorizontalIcon /></NIcon>
      </template>
    </NButton>

    <div
      v-if="open"
      :id="panelId"
      class="call-audio-panel"
      role="dialog"
      :aria-label="t('calls.audio.label')"
      :aria-busy="busy"
    >
      <p v-if="unavailable" class="call-audio-unsupported">
        <TriangleAlertIcon class="call-audio-unsupported-icon" :size="16" aria-hidden="true" />
        <span>{{ t("calls.audio.unsupported") }}</span>
      </p>

      <div class="call-audio-row">
        <label class="call-audio-name" :for="suppressionId">
          {{ t("calls.audio.noiseSuppression") }}
        </label>
        <button
          :id="suppressionId"
          type="button"
          role="switch"
          class="call-audio-switch"
          data-setting="noise-suppression"
          :aria-checked="settings.noiseSuppression"
          :aria-disabled="busy || undefined"
          :disabled="unavailable"
          @click="update({ noiseSuppression: !settings.noiseSuppression })"
        />
      </div>

      <div class="call-audio-gate">
        <div class="call-audio-row">
          <label
            class="call-audio-name"
            :class="{ 'call-audio-name--disabled': gateDisabled }"
            :for="gateId"
          >
            {{ t("calls.audio.noiseGate") }}
          </label>
          <button
            :id="gateId"
            type="button"
            role="switch"
            class="call-audio-switch"
            data-setting="noise-gate"
            :aria-checked="settings.noiseGate"
            :aria-disabled="busy || undefined"
            :disabled="gateDisabled"
            @click="update({ noiseGate: !settings.noiseGate })"
          />
        </div>

        <fieldset v-if="gateOn" class="call-audio-modes" data-setting="gate-mode">
          <legend class="call-audio-legend">{{ t("calls.audio.sensitivity") }}</legend>
          <div class="call-audio-segments">
            <label v-for="mode in GATE_MODES" :key="mode" class="call-audio-mode">
              <input
                class="call-audio-mode-input"
                type="radio"
                :name="modeName"
                :value="mode"
                :checked="settings.gateMode === mode"
                :aria-disabled="busy || undefined"
                @click="holdWhileBusy"
                @change="update({ gateMode: mode })"
              />
              <span class="call-audio-mode-label">{{ t(`calls.audio.${mode}`) }}</span>
            </label>
          </div>
        </fieldset>

        <CallGateTrack
          v-if="manual"
          :threshold="gateLevelOf(settings)"
          :busy="busy"
          :label="t('calls.audio.threshold')"
          @commit="update({ gateLevel: $event })"
        />

        <p v-if="manual" class="call-audio-hint">{{ t("calls.audio.manualHint") }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.call-audio {
  display: flex;
}

/* Centred on the control bar, not on the trigger, so a narrow screen cannot cut it off. */
.call-audio-panel {
  position: absolute;
  z-index: 10;
  bottom: calc(100% + 12px);
  left: 50%;
  display: flex;
  box-sizing: border-box;
  width: min(300px, calc(100vw - 24px));
  max-height: calc(100vh - 160px);
  flex-direction: column;
  gap: 12px;
  padding: 14px 16px;
  overflow-y: auto;
  border-radius: 10px;
  background: var(--popover-color);
  box-shadow: var(--box-shadow-2);
  color: var(--text-color-2);
  font-size: var(--font-size);
  translate: -50% 0;
  animation: call-audio-enter 160ms cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes call-audio-enter {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
}

.call-audio-unsupported {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  padding: 8px 10px;
  border-radius: var(--border-radius);
  background: color-mix(in srgb, var(--warning-color) 14%, transparent);
  color: var(--text-color-1);
  font-size: var(--font-size-small);
}

.call-audio-unsupported-icon {
  flex: 0 0 auto;
  color: var(--warning-color);
}

.call-audio-row {
  display: flex;
  min-height: 28px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.call-audio-name {
  flex: 1 1 auto;
  color: var(--text-color-1);
  cursor: pointer;
  user-select: none;
}

.call-audio-name--disabled {
  color: var(--text-color-disabled);
  cursor: default;
}

.call-audio-switch {
  position: relative;
  width: 40px;
  height: 22px;
  flex: 0 0 auto;
  padding: 0;
  border: 1px solid var(--border-color);
  border-radius: 999px;
  background: transparent;
  cursor: pointer;
}

.call-audio-switch::before {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--text-color-3);
  content: "";
  transition:
    translate 160ms cubic-bezier(0.16, 1, 0.3, 1),
    background-color 160ms;
}

.call-audio-switch[aria-checked="true"] {
  border-color: var(--primary-color);
  background: var(--primary-color);
}

.call-audio-switch[aria-checked="true"]::before {
  background: var(--base-color);
  translate: 18px 0;
}

.call-audio-switch:disabled,
.call-audio-switch[aria-disabled="true"] {
  cursor: not-allowed;
  opacity: var(--opacity-disabled);
}

.call-audio-switch:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}

.call-audio-gate {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-top: 12px;
  border-top: 1px solid var(--divider-color);
}

.call-audio-modes {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

.call-audio-legend {
  position: absolute;
  overflow: hidden;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
  white-space: nowrap;
}

.call-audio-segments {
  display: grid;
  grid-template-columns: 1fr 1fr;
}

.call-audio-mode {
  position: relative;
}

.call-audio-mode-input {
  position: absolute;
  inset: 0;
  margin: 0;
  cursor: pointer;
  opacity: 0;
}

.call-audio-mode-label {
  display: block;
  padding: 4px 8px;
  border: 1px solid var(--border-color);
  font-size: var(--font-size-small);
  pointer-events: none;
  text-align: center;
}

.call-audio-mode:first-child .call-audio-mode-label {
  border-radius: var(--border-radius) 0 0 var(--border-radius);
}

.call-audio-mode:last-child .call-audio-mode-label {
  margin-left: -1px;
  border-radius: 0 var(--border-radius) var(--border-radius) 0;
}

.call-audio-mode-input:checked + .call-audio-mode-label {
  position: relative;
  border-color: var(--primary-color);
  background: color-mix(in srgb, var(--primary-color) 14%, transparent);
  color: var(--text-color-1);
}

.call-audio-mode-input:focus-visible + .call-audio-mode-label {
  outline: 2px solid var(--primary-color);
  outline-offset: 2px;
}

.call-audio-hint {
  margin: 0;
  font-size: var(--font-size-mini);
  line-height: 1.5;
}

@media (prefers-reduced-motion: reduce) {
  .call-audio-panel {
    animation: none;
  }

  .call-audio-switch::before {
    transition: none;
  }
}
</style>
