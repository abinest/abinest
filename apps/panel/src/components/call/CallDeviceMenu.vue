<script setup lang="ts">
import { CheckIcon, ChevronUpIcon } from "@lucide/vue";
import {
  type DropdownGroupOption,
  type DropdownOption,
  NButton,
  NDropdown,
  NIcon,
  useMessage,
} from "naive-ui";
import { computed, h, ref } from "vue";
import { useI18n } from "vue-i18n";

import { useCallError } from "@/composables/useCallError";
import { type CallDeviceKind } from "@/lib/call-media";
import { useCallStore } from "@/stores/call.store";

const { t } = useI18n();
const message = useMessage();
const calls = useCallStore();
const { callErrorMessage } = useCallError();
const switching = ref(false);

function checkIcon() {
  return h(NIcon, null, { default: () => h(CheckIcon) });
}

function group(kind: CallDeviceKind, label: string): DropdownGroupOption {
  const listed = calls.devices[kind];
  const active = calls.activeDevices[kind];
  // `default`, or nothing reported yet, matches no listed device.
  const current = listed.some((device) => device.deviceId === active) ? active : "default";
  const entries = [
    { id: "default", name: t("calls.devices.systemDefault") },
    ...listed.map((device, index) => ({
      id: device.deviceId,
      name: device.label || t("calls.devices.unnamed", { number: index + 1 }),
    })),
  ];
  return {
    type: "group",
    key: kind,
    label,
    children: entries.map(({ id, name }) => ({
      key: `${kind}:${id}`,
      label: () => h("span", { class: "call-device-name", title: name }, name),
      ...(id === current ? { icon: checkIcon, current: true } : {}),
    })),
  };
}

const options = computed(() => [
  group("audioinput", t("calls.devices.microphone")),
  ...(calls.canSelectSpeaker ? [group("audiooutput", t("calls.devices.speaker"))] : []),
]);

// Naive drops an option's own `props` for options inside a group.
function nodeProps(option: DropdownOption) {
  return option.current === true ? { "aria-current": "true" as const } : {};
}

async function choose(key: string): Promise<void> {
  // Only the first colon separates: a device id may contain more.
  const separator = key.indexOf(":");
  const kind = key.slice(0, separator) === "audiooutput" ? "audiooutput" : "audioinput";
  switching.value = true;
  try {
    await calls.selectDevice(kind, key.slice(separator + 1));
  } catch (error) {
    message.error(callErrorMessage(error));
  } finally {
    switching.value = false;
  }
}
</script>

<template>
  <NDropdown
    trigger="click"
    placement="top"
    :options="options"
    :node-props="nodeProps"
    @select="choose"
  >
    <NButton
      data-action="devices"
      class="call-device-trigger"
      circle
      quaternary
      :loading="switching"
      :disabled="switching"
      :aria-label="t('calls.devices.label')"
      :title="t('calls.devices.label')"
      aria-haspopup="menu"
    >
      <template #icon>
        <NIcon><ChevronUpIcon /></NIcon>
      </template>
    </NButton>
  </NDropdown>
</template>

<style scoped>
/* Pulls the trigger into the mute button's group, out of the dock's wider gap. */
.call-device-trigger {
  align-self: center;
  margin-left: -10px;
}

/* Global: the menu is teleported and its labels carry no scope attribute. */
:global(.call-device-name) {
  display: inline-block;
  overflow: hidden;
  max-width: min(320px, 60vw);
  text-overflow: ellipsis;
  vertical-align: bottom;
  white-space: nowrap;
}
</style>
