<script setup lang="ts">
import { usePluginContext, type PanelSlotProps } from "@abinest/plugin-sdk-panel";
import { HandIcon } from "@lucide/vue";
import { NButton, NEmpty, NIcon, NList, NListItem, NPopover, NSpin, NText } from "naive-ui";
import { ref, watch } from "vue";

import { callsResponseSchema, type HelloCall } from "./contract";

const props = defineProps<PanelSlotProps["room.header.actions"]>();

const { api } = usePluginContext();

const open = ref(false);
const loading = ref(false);
const failed = ref(false);
const calls = ref<HelloCall[]>([]);
let latest = 0;

const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "short", timeStyle: "short" });

async function load(): Promise<void> {
  const request = ++latest;
  loading.value = true;
  failed.value = false;
  try {
    const body = callsResponseSchema.parse(await api.get("/calls", { roomId: props.roomId }));
    if (request === latest) {
      calls.value = body.data;
    }
  } catch {
    if (request === latest) {
      calls.value = [];
      failed.value = true;
    }
  } finally {
    if (request === latest) {
      loading.value = false;
    }
  }
}

function onShowChange(show: boolean): void {
  open.value = show;
  if (show) {
    void load();
  }
}

watch(
  () => props.roomId,
  () => {
    if (open.value) {
      void load();
    }
  },
);
</script>

<template>
  <NPopover trigger="click" placement="bottom-end" @update:show="onShowChange">
    <template #trigger>
      <NButton quaternary circle aria-label="Hello calls in this room">
        <template #icon>
          <NIcon><HandIcon /></NIcon>
        </template>
      </NButton>
    </template>
    <div class="hello-calls">
      <NSpin v-if="loading" size="small" />
      <NText v-else-if="failed" type="error"> Could not load hello calls. </NText>
      <NEmpty v-else-if="calls.length === 0" size="small" description="No hello calls yet" />
      <NList v-else>
        <NListItem v-for="call in calls" :key="call.id">
          <div class="hello-call-args">
            {{ call.args || "(no arguments)" }}
          </div>
          <NText depth="3">
            {{ timeFormat.format(call.createdAt) }}
          </NText>
        </NListItem>
      </NList>
    </div>
  </NPopover>
</template>

<style scoped>
.hello-calls {
  min-width: 220px;
  max-width: 320px;
  max-height: 280px;
  overflow-y: auto;
}

.hello-call-args {
  overflow-wrap: anywhere;
}
</style>
