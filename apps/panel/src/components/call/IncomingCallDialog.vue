<script setup lang="ts">
import { type CallView } from "@abinest/contracts";
import { PhoneIcon, PhoneOffIcon } from "@lucide/vue";
import { NButton, NCard, NIcon, NText, useMessage } from "naive-ui";
import { computed, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";

import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useCallError } from "@/composables/useCallError";
import { useCallLabel } from "@/composables/useCallLabel";
import { MicrophoneUnavailableError } from "@/lib/call-media";
import { personLabel } from "@/lib/person-label";
import { useCallStore } from "@/stores/call.store";

const { t } = useI18n();
const message = useMessage();
const calls = useCallStore();
const { callErrorMessage } = useCallError();
const { callLabel } = useCallLabel();
// Held so the content does not blank out while the closing transition runs.
const shown = shallowRef<CallView | null>(null);
const pending = ref<"accept" | "decline" | null>(null);
const microphoneError = ref<string | null>(null);

watch(
  () => calls.incoming,
  (next) => {
    if (!next) {
      return;
    }
    if (next.id !== shown.value?.id) {
      pending.value = null;
      microphoneError.value = null;
    }
    shown.value = next;
  },
  { immediate: true },
);

const caller = computed(
  () => shown.value?.participants.find((item) => item.user.id === shown.value?.callerId)?.user,
);
const isGroup = computed(() => shown.value?.roomKind === "GROUP");
const title = computed(() => (shown.value ? callLabel(shown.value) : null));
const callerEmail = computed(() => {
  const person = caller.value;
  return !isGroup.value && person && personLabel(person) !== person.email ? person.email : null;
});
// A group card is headed by the group, so this line is where the caller is named.
const kind = computed(() =>
  isGroup.value && caller.value
    ? t("calls.incomingFrom", { name: personLabel(caller.value) })
    : t("calls.incoming"),
);
// This card shows only while the tab holds no call, so being busy means another tab or device.
const busyElsewhere = computed(() => calls.isBusy);
const acceptLabel = computed(() =>
  busyElsewhere.value ? t("calls.endAndAccept") : t("calls.accept"),
);

async function accept(): Promise<void> {
  const callId = shown.value?.id;
  if (!callId) {
    return;
  }
  pending.value = "accept";
  microphoneError.value = null;
  try {
    await calls.accept(callId, busyElsewhere.value ? { endActive: true } : {});
  } catch (error) {
    if (error instanceof MicrophoneUnavailableError) {
      microphoneError.value = callErrorMessage(error);
    } else {
      // The card may be closing, so the reason cannot live inside it.
      message.error(callErrorMessage(error));
      await calls.sync().catch(() => undefined);
    }
  } finally {
    pending.value = null;
  }
}

async function decline(): Promise<void> {
  const callId = shown.value?.id;
  if (!callId) {
    return;
  }
  pending.value = "decline";
  try {
    await calls.decline(callId);
  } catch (error) {
    message.error(callErrorMessage(error));
    await calls.sync().catch(() => undefined);
  } finally {
    pending.value = null;
  }
}
</script>

<template>
  <Teleport to="body">
    <!-- The card never takes focus, so assistive technology is told about the call instead. -->
    <span class="incoming-call-announcer" role="alert">
      <template v-if="calls.incoming && caller">
        {{ t("calls.incoming") }}: {{ title }}{{ isGroup ? `, ${kind}` : "" }}
      </template>
    </span>
    <Transition name="incoming-call">
      <div v-if="calls.incoming && shown && caller" class="incoming-call-anchor">
        <NCard
          class="incoming-call"
          role="dialog"
          aria-labelledby="incoming-call-name"
          aria-describedby="incoming-call-kind"
        >
          <div class="incoming-call-body">
            <span class="incoming-call-face">
              <PersonAvatar :person="caller" :size="80" />
            </span>
            <NText id="incoming-call-name" class="incoming-call-name" tag="h2">
              {{ title }}
            </NText>
            <NText v-if="callerEmail" class="incoming-call-email" depth="3">
              {{ callerEmail }}
            </NText>
            <NText id="incoming-call-kind" class="incoming-call-kind" depth="2">
              {{ kind }}
            </NText>
            <NText v-if="busyElsewhere" class="incoming-call-note" type="warning">
              {{ t("calls.busyElsewhere") }}
            </NText>
            <NText v-if="microphoneError" class="incoming-call-note" type="error" role="alert">
              {{ microphoneError }}
            </NText>
            <div class="incoming-call-actions">
              <div class="incoming-call-action">
                <NButton
                  data-action="decline"
                  class="incoming-call-button"
                  circle
                  type="error"
                  :aria-label="t('calls.decline')"
                  :loading="pending === 'decline'"
                  :disabled="pending !== null"
                  @click="decline"
                >
                  <template #icon>
                    <NIcon :size="24"><PhoneOffIcon /></NIcon>
                  </template>
                </NButton>
                <NText class="incoming-call-label" depth="2" aria-hidden="true">
                  {{ t("calls.decline") }}
                </NText>
              </div>
              <div class="incoming-call-action">
                <NButton
                  data-action="accept"
                  class="incoming-call-button"
                  circle
                  type="primary"
                  :aria-label="acceptLabel"
                  :loading="pending === 'accept'"
                  :disabled="pending !== null || calls.joining"
                  @click="accept"
                >
                  <template #icon>
                    <NIcon :size="24"><PhoneIcon /></NIcon>
                  </template>
                </NButton>
                <NText class="incoming-call-label" depth="2" aria-hidden="true">
                  {{ acceptLabel }}
                </NText>
              </div>
            </div>
          </div>
        </NCard>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.incoming-call-announcer {
  position: fixed;
  overflow: hidden;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* Above Naive's modals and drawers, so a call is never hidden behind one. */
.incoming-call-anchor {
  position: fixed;
  z-index: 3000;
  top: 16px;
  inset-inline-end: 16px;
  width: min(18.5rem, calc(100vw - 32px));
}

.incoming-call {
  max-height: calc(100dvh - 32px);
  overflow-y: auto;
  border-radius: 10px;
  box-shadow: var(--box-shadow-3);
}

.incoming-call-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.incoming-call-face {
  position: relative;
  display: flex;
  margin: 14px 0 22px;
}

.incoming-call-face::before,
.incoming-call-face::after {
  position: absolute;
  inset: -5px;
  border: 2px solid var(--primary-color);
  border-radius: 50%;
  content: "";
  opacity: 0;
  pointer-events: none;
  animation: incoming-call-ring 2s cubic-bezier(0.16, 1, 0.3, 1) infinite;
}

.incoming-call-face::after {
  animation-delay: 0.6s;
}

.incoming-call-name {
  max-width: 100%;
  margin: 0;
  overflow-wrap: anywhere;
  font-size: 1.125rem;
  font-weight: 650;
  line-height: 1.25;
  text-wrap: balance;
}

.incoming-call-email {
  max-width: 100%;
  margin-top: 2px;
  overflow-wrap: anywhere;
  font-size: 12px;
  line-height: 1.3;
}

.incoming-call-kind {
  margin-top: 10px;
}

.incoming-call-note {
  margin-top: 10px;
  font-size: 12px;
  line-height: 1.45;
  text-wrap: balance;
}

.incoming-call-actions {
  display: grid;
  width: 100%;
  margin-top: 22px;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}

.incoming-call-action {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.incoming-call-button {
  width: 56px;
  height: 56px;
}

.incoming-call-label {
  font-size: 12px;
  line-height: 1.3;
}

.incoming-call-enter-active {
  transition:
    opacity 240ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 240ms cubic-bezier(0.16, 1, 0.3, 1);
}

.incoming-call-leave-active {
  transition:
    opacity 160ms ease-in,
    transform 160ms ease-in;
}

.incoming-call-enter-from,
.incoming-call-leave-to {
  opacity: 0;
  transform: translateY(-12px);
}

@keyframes incoming-call-ring {
  from {
    opacity: 0.9;
    transform: scale(0.94);
  }

  to {
    opacity: 0;
    transform: scale(1.28);
  }
}

@media (prefers-reduced-motion: reduce) {
  .incoming-call-face::before {
    opacity: 1;
    animation: none;
  }

  .incoming-call-face::after {
    animation: none;
  }

  .incoming-call-enter-active,
  .incoming-call-leave-active {
    transition: none;
  }
}
</style>
