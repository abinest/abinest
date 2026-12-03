<script setup lang="ts">
import { type CallView } from "@abinest/contracts";
import { NButton, NFlex, NSpin, NText } from "naive-ui";
import { computed, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import CallControls from "@/components/call/CallControls.vue";
import CallQuality from "@/components/call/CallQuality.vue";
import CallScreenStage from "@/components/call/CallScreenStage.vue";
import CallTile from "@/components/call/CallTile.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useCallElapsed } from "@/composables/useCallElapsed";
import { useCallEndStatus } from "@/composables/useCallEndStatus";
import { useCallViewRoute } from "@/composables/useCallViewRoute";
import { formatCallDuration } from "@/lib/call-duration";
import { personLabel } from "@/lib/person-label";
import { type CallViewState, useCallStore } from "@/stores/call.store";

const { t } = useI18n();
const router = useRouter();
const calls = useCallStore();
const { shownCallId } = useCallViewRoute();
const { elapsed } = useCallElapsed();
const { endStatus } = useCallEndStatus();

// Null while the route is on its way elsewhere, so leaving never counts as an unknown call.
const state = computed<CallViewState | null>(() => {
  if (!shownCallId.value) {
    return null;
  }
  const view = calls.viewOf(shownCallId.value);
  // While this tab accepts, the realtime update can arrive before the response does.
  if (calls.joining && view.kind === "elsewhere" && view.reason === "other-device") {
    return { kind: "loading" };
  }
  return view;
});

const call = computed<CallView | null>(() =>
  state.value && "call" in state.value ? state.value.call : null,
);
const peer = computed(() => (call.value ? calls.otherParticipantOf(call.value)?.user : undefined));
const held = computed(() => state.value?.kind === "outgoing" || state.value?.kind === "live");
const ended = computed(() => state.value?.kind === "ended");
const reconnecting = computed(() => held.value && calls.signals.reconnecting);
const screen = computed(() => (held.value ? calls.remoteScreen : null));
const sharing = computed(() => held.value && calls.sharing);

const tiles = computed(() => {
  const view = call.value;
  if (!view || ended.value) {
    return [];
  }
  const selfId = calls.participationOf(view)?.user.id;
  return view.participants
    .filter((item) => item.state === "RINGING" || item.state === "JOINED")
    .map((participant) => {
      const id = participant.user.id;
      const self = id === selfId;
      return {
        participant,
        self,
        ringing: participant.state === "RINGING",
        speaking: held.value && calls.signals.speaking.has(id),
        muted: held.value && (self ? calls.muted : calls.signals.remoteMuted.has(id)),
        stream: held.value && !screen.value ? (calls.cameras.get(id) ?? null) : null,
        mirrored: self,
      };
    })
    .sort((left, right) => Number(right.self) - Number(left.self));
});

const status = computed(() => {
  const view = state.value;
  switch (view?.kind) {
    case "outgoing":
      return t("calls.calling");
    case "live":
      return elapsed.value ?? "";
    case "elsewhere":
      return view.reason === "ringing" ? t("calls.ringingHere") : t("calls.elsewhere");
    case "ended":
      return endStatus(view.call);
    case "loading":
    case "missing":
    case undefined:
      return "";
  }
});

// Kept apart from the visible status so the ticking elapsed time is never announced.
const announcement = computed(() => {
  switch (state.value?.kind) {
    case "outgoing":
    case "live":
      if (reconnecting.value) {
        return t("calls.reconnecting");
      }
      if (sharing.value) {
        return t("calls.screen.sharing");
      }
      return state.value.kind === "live" ? t("calls.live") : t("calls.calling");
    case "ended":
      return status.value;
    case "elsewhere":
    case "loading":
    case "missing":
    case undefined:
      return "";
  }
});

const duration = computed(() => {
  const view = call.value;
  if (!ended.value || !view?.answeredAt || !view.endedAt) {
    return null;
  }
  return t("calls.duration", {
    duration: formatCallDuration(Date.parse(view.endedAt) - Date.parse(view.answeredAt)),
  });
});

watch(
  () => state.value?.kind,
  (kind) => {
    if (kind === "missing") {
      void router.replace({ name: "dashboard" });
    }
  },
  { immediate: true },
);

// The view already shows how the call ended, so the call bar must not repeat it afterwards.
watch(
  () => ended.value && calls.lastEnded?.id === shownCallId.value,
  (repeated) => {
    if (repeated) {
      calls.dismissEnded();
    }
  },
  { immediate: true },
);

function close(): void {
  const roomId = call.value?.roomId;
  // vue-router records the previous in-app location here; it is empty on a tab's first page.
  if (router.options.history.state.back) {
    router.back();
  } else if (roomId) {
    void router.replace({ name: "rooms", params: { roomId } });
  }
}

function openChat(): void {
  const roomId = call.value?.roomId;
  if (roomId) {
    void router.push({ name: "rooms", params: { roomId } });
  }
}
</script>

<template>
  <div class="call-view">
    <!-- Outside every branch: a live region is only announced if it already exists when it changes. -->
    <span class="call-view-announcer" role="status">{{ announcement }}</span>
    <template v-if="call && peer">
      <header class="call-view-header">
        <NText tag="h1" class="call-view-title" :title="personLabel(peer)">
          {{ personLabel(peer) }}
        </NText>
        <NText
          v-if="held"
          class="call-view-status"
          :type="reconnecting ? 'warning' : undefined"
          :depth="reconnecting ? undefined : 3"
        >
          {{ reconnecting ? t("calls.reconnecting") : status }}
        </NText>
        <CallQuality v-if="held" class="call-view-quality" :quality="calls.signals.quality" />
      </header>

      <div class="call-view-stage">
        <div v-if="ended" class="call-view-summary">
          <PersonAvatar :person="peer" :size="112" />
          <span class="call-view-outcome">
            <NText class="call-view-status" strong>{{ status }}</NText>
            <NText v-if="duration" class="call-view-duration" depth="3">{{ duration }}</NText>
          </span>
        </div>
        <template v-else>
          <template v-if="screen">
            <CallScreenStage :stream="screen.stream" :sharer="personLabel(peer)" />
            <div class="call-view-strip">
              <CallTile
                v-for="tile in tiles"
                :key="tile.participant.user.id"
                v-bind="tile"
                compact
              />
            </div>
          </template>
          <div v-else class="call-view-tiles">
            <CallTile v-for="tile in tiles" :key="tile.participant.user.id" v-bind="tile" />
          </div>
          <NText v-if="sharing" class="call-view-sharing" depth="2">
            {{ t("calls.screen.sharing") }}
          </NText>
        </template>
      </div>

      <footer class="call-view-bar">
        <CallControls
          v-if="held"
          dock
          :hang-up-label="state?.kind === 'outgoing' ? t('calls.cancel') : undefined"
        />
        <NFlex v-else-if="ended" justify="center" :size="12">
          <NButton data-action="open-chat" size="large" secondary @click="openChat">
            {{ t("calls.openChat") }}
          </NButton>
          <NButton data-action="close" size="large" type="primary" @click="close">
            {{ t("calls.close") }}
          </NButton>
        </NFlex>
        <NText v-else class="call-view-status call-view-note" depth="2">{{ status }}</NText>
      </footer>
    </template>
    <div v-else-if="state?.kind === 'loading'" class="call-view-loading">
      <NSpin :aria-label="t('calls.loading')" />
    </div>
  </div>
</template>

<style scoped>
.call-view-announcer {
  position: absolute;
  overflow: hidden;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
  white-space: nowrap;
}

.call-view {
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}

/* Shares the room header's measure, so moving between a chat and its call stays level. */
.call-view-header {
  display: flex;
  flex: 0 0 auto;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 12px;
  min-width: 0;
  min-height: 40px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--divider-color);
}

.call-view-title {
  overflow: hidden;
  min-width: 0;
  max-width: 100%;
  margin: 0;
  font-size: 1.125rem;
  font-weight: 650;
  line-height: 1.25;
  letter-spacing: -0.02em;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.call-view-header .call-view-status {
  font-variant-numeric: tabular-nums;
}

.call-view-quality {
  margin-left: auto;
}

.call-view-stage {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  padding-block: 16px;
  overflow-y: auto;
  container-type: inline-size;
}

.call-view-tiles {
  display: flex;
  flex: 1 1 auto;
  gap: 16px;
  min-width: 0;
}

@container (max-width: 560px) {
  .call-view-tiles {
    flex-direction: column;
    gap: 8px;
  }
}

.call-view-strip {
  display: flex;
  flex: 0 0 auto;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
}

.call-view-sharing {
  flex: 0 0 auto;
  text-align: center;
}

/* Auto margins centre without clipping the top when the stage is too short and scrolls. */
.call-view-summary {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  margin: auto;
}

.call-view-outcome {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
}

.call-view-duration {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

/* One height in every state, so the stage does not jump when the call changes. */
.call-view-bar {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  min-height: 84px;
  padding-top: 16px;
  border-top: 1px solid var(--divider-color);
}

.call-view-note {
  max-width: 65ch;
  text-align: center;
}

.call-view-loading {
  display: grid;
  flex: 1 1 auto;
  place-items: center;
}
</style>
