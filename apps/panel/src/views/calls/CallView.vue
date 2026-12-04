<script setup lang="ts">
import { type CallView } from "@abinest/contracts";
import { NButton, NFlex, NSpin, NText } from "naive-ui";
import { computed, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import CallControls from "@/components/call/CallControls.vue";
import CallGroupFace from "@/components/call/CallGroupFace.vue";
import CallQuality from "@/components/call/CallQuality.vue";
import CallScreenStage from "@/components/call/CallScreenStage.vue";
import CallTile from "@/components/call/CallTile.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useCallElapsed } from "@/composables/useCallElapsed";
import { useCallEndStatus } from "@/composables/useCallEndStatus";
import { useCallError } from "@/composables/useCallError";
import { participantLabel, useCallLabel } from "@/composables/useCallLabel";
import { useCallViewRoute } from "@/composables/useCallViewRoute";
import { formatCallDuration } from "@/lib/call-duration";
import { normalizeError } from "@/lib/problem-detail";
import { type CallViewState, useCallStore } from "@/stores/call.store";

const { t } = useI18n();
const router = useRouter();
const calls = useCallStore();
const { shownCallId } = useCallViewRoute();
const { elapsed } = useCallElapsed();
const { endStatus } = useCallEndStatus();
const { callPeer, callLabel } = useCallLabel();
const { callErrorMessage } = useCallError();
const joinPending = ref(false);
const joinError = ref<string | null>(null);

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
const peer = computed(() => (call.value ? callPeer(call.value) : undefined));
const label = computed(() => (call.value ? callLabel(call.value) : null));
const held = computed(() => state.value?.kind === "outgoing" || state.value?.kind === "live");
const ended = computed(() => state.value?.kind === "ended");
const joinable = computed(() => (state.value?.kind === "joinable" ? state.value : null));
const reconnecting = computed(() => held.value && calls.signals.reconnecting);
const screen = computed(() => (held.value ? calls.remoteScreen : null));
const sharing = computed(() => held.value && calls.sharing);
const screenSharer = computed(() =>
  call.value && screen.value ? participantLabel(call.value, screen.value.userId) : "",
);
const replacedNotice = computed(() => {
  const userId = held.value ? calls.shareReplacedBy : null;
  return call.value && userId
    ? t("calls.screen.replaced", { name: participantLabel(call.value, userId) })
    : null;
});

const tiles = computed(() => {
  const view = call.value;
  if (!view || ended.value) {
    return [];
  }
  const selfId = calls.participationOf(view)?.user.id;
  return view.participants
    .filter((item) => item.state === "JOINED" || (item.state === "RINGING" && !joinable.value))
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
    case "joinable":
      return t(view.left ? "calls.youLeft" : "calls.inProgress");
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
      if (replacedNotice.value) {
        return replacedNotice.value;
      }
      if (sharing.value) {
        return t("calls.screen.sharing");
      }
      return state.value.kind === "live" ? t("calls.live") : t("calls.calling");
    case "ended":
    case "joinable":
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

watch(shownCallId, () => {
  joinError.value = null;
});

async function join(): Promise<void> {
  const callId = joinable.value?.call.id;
  if (!callId) {
    return;
  }
  joinPending.value = true;
  joinError.value = null;
  try {
    await calls.join(callId);
  } catch (error) {
    joinError.value = callErrorMessage(error);
    // The live list no longer has an ended call, so syncing would redirect before its end arrives.
    if (normalizeError(error).code !== "CALL_ENDED") {
      await calls.sync().catch(() => undefined);
    }
  } finally {
    joinPending.value = false;
  }
}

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
    <template v-if="call && label">
      <header class="call-view-header">
        <NText tag="h1" class="call-view-title" :title="label">
          {{ label }}
        </NText>
        <NText
          v-if="held || joinable"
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
          <PersonAvatar v-if="peer" :person="peer" :size="112" />
          <CallGroupFace v-else :size="112" />
          <span class="call-view-outcome">
            <NText class="call-view-status" strong>{{ status }}</NText>
            <NText v-if="duration" class="call-view-duration" depth="3">{{ duration }}</NText>
          </span>
        </div>
        <template v-else>
          <template v-if="screen">
            <CallScreenStage :stream="screen.stream" :sharer="screenSharer" />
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
          <NText v-if="replacedNotice" class="call-view-replaced" depth="2">
            {{ replacedNotice }}
          </NText>
          <NText v-if="joinable && joinError" class="call-view-error" type="error" role="alert">
            {{ joinError }}
          </NText>
        </template>
      </div>

      <footer class="call-view-bar">
        <CallControls
          v-if="held"
          dock
          :hang-up-label="state?.kind === 'outgoing' ? t('calls.cancel') : undefined"
        />
        <NFlex v-else-if="ended || joinable" justify="center" :size="12">
          <NButton data-action="open-chat" size="large" secondary @click="openChat">
            {{ t("calls.openChat") }}
          </NButton>
          <NButton
            data-action="close"
            size="large"
            :type="joinable ? 'default' : 'primary'"
            :secondary="joinable !== null"
            @click="close"
          >
            {{ t("calls.close") }}
          </NButton>
          <NButton
            v-if="joinable"
            data-action="join"
            size="large"
            type="primary"
            :loading="joinPending"
            :disabled="calls.isBusy || calls.joining"
            @click="join"
          >
            {{ t(joinable.left ? "calls.rejoin" : "calls.join") }}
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

/* auto-fit, not auto-fill: empty tracks would keep a two-person call from filling the stage. */
.call-view-tiles {
  display: grid;
  flex: 1 1 auto;
  grid-template-columns: repeat(auto-fit, minmax(min(12rem, 100%), 1fr));
  gap: 16px;
  min-width: 0;
}

@container (max-width: 560px) {
  .call-view-tiles {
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

.call-view-sharing,
.call-view-replaced,
.call-view-error {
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
