<script setup lang="ts">
import { type UserAvailability } from "@abinest/contracts";
import { ChevronsUpDownIcon, LoaderCircleIcon } from "@lucide/vue";
import { useMutation } from "@tanstack/vue-query";
import { NPopover, useMessage } from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, nextTick, ref, useId, useTemplateRef } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";

import { authApi } from "@/api/auth.api";
import UserMenuAvatar from "@/components/layout/user-menu/UserMenuAvatar.vue";
import UserMenuPanel from "@/components/layout/user-menu/UserMenuPanel.vue";
import { useAvailabilityLabel } from "@/composables/useAvailabilityLabel";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useThemeSwitch } from "@/composables/useThemeSwitch";
import { useAuthStore } from "@/stores/auth.store";

const emit = defineEmits<{ navigate: [] }>();

const { t } = useI18n();
const router = useRouter();
const auth = useAuthStore();
const message = useMessage();
const { messageFor } = useErrorMessage();
const statusLabel = useAvailabilityLabel();
const theme = useThemeSwitch();
const { user } = storeToRefs(auth);

const open = ref(false);
const panelId = useId();
const trigger = useTemplateRef<HTMLButtonElement>("trigger");
const panel = useTemplateRef<HTMLDivElement>("panel");

const availability = useMutation({
  mutationFn: (value: UserAvailability) => authApi.updateAvailability({ availability: value }),
  onSuccess: (next) => {
    auth.setUser(next);
    message.success(t("presence.updated"));
  },
});

const signOut = useMutation({
  mutationFn: () => auth.logout(),
  onSuccess: async () => {
    message.success(t("auth.signedOut"));
    await router.push({ name: "login" });
  },
});

const name = computed(() => {
  const trimmed = user.value?.name?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : (user.value?.email ?? "…");
});

const availabilityLabel = computed(() => statusLabel(user.value?.availability ?? "AVAILABLE"));

const statusPending = computed(() =>
  availability.isPending.value ? (availability.variables.value ?? null) : null,
);

const busy = computed(
  () => availability.isPending.value || signOut.isPending.value || theme.pending.value !== null,
);

const statusError = computed(() =>
  availability.error.value ? messageFor(availability.error.value) : null,
);

function setOpen(next: boolean): void {
  open.value = next;
  if (!next) {
    // Resetting a pending write would drop the trigger's busy state while it is still in flight.
    if (!availability.isPending.value) {
      availability.reset();
    }
    theme.clearError();
  }
}

function focusables(): HTMLElement[] {
  const nodes = panel.value?.querySelectorAll<HTMLElement>("a[href], button:not(:disabled)") ?? [];
  // A collapsing status list stays in the DOM while hidden.
  return [...nodes].filter((node) => node.closest("[style*='display: none']") === null);
}

async function onTriggerClick(): Promise<void> {
  setOpen(!open.value);
  if (!open.value) {
    return;
  }
  await nextTick();
  // The follower positions the panel a frame after it mounts; focusing earlier can scroll the page.
  requestAnimationFrame(() => {
    const current = panel.value?.querySelector<HTMLElement>("[aria-current='page']");
    (current ?? focusables()[0])?.focus({ preventScroll: true });
  });
}

function closeAndRefocus(): void {
  setOpen(false);
  trigger.value?.focus();
}

function onClickOutside(event: MouseEvent): void {
  if (event.target instanceof Node && trigger.value?.contains(event.target)) {
    return;
  }
  setOpen(false);
}

function onKeydown(event: KeyboardEvent): void {
  if (!open.value) {
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    // Keeps the mobile drawer that hosts the menu from closing on the same key.
    event.stopPropagation();
    closeAndRefocus();
    return;
  }
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
    return;
  }
  const items = focusables();
  if (items.length === 0) {
    return;
  }
  event.preventDefault();
  const index = items.indexOf(document.activeElement as HTMLElement); // Safe: only compared.
  const step = event.key === "ArrowDown" ? 1 : -1;
  const next = index === -1 ? 0 : (index + step + items.length) % items.length;
  items[next]?.focus();
}

function onFocusOut(event: FocusEvent): void {
  const next = event.relatedTarget;
  if (!(next instanceof Node) || panel.value?.contains(next) || next === trigger.value) {
    return;
  }
  setOpen(false);
}

function onNavigate(): void {
  setOpen(false);
  emit("navigate");
}
</script>

<template>
  <NPopover
    :show="open"
    trigger="manual"
    placement="top-start"
    :show-arrow="false"
    raw
    @clickoutside="onClickOutside"
  >
    <template #trigger>
      <button
        ref="trigger"
        type="button"
        class="user-menu-trigger"
        :class="{ 'user-menu-trigger--open': open }"
        :aria-label="`${name}, ${availabilityLabel}`"
        :aria-busy="busy || undefined"
        aria-haspopup="dialog"
        :aria-expanded="open"
        :aria-controls="open ? panelId : undefined"
        @click="onTriggerClick"
        @keydown="onKeydown"
      >
        <UserMenuAvatar :user="user" :size="28" />
        <span class="user-menu-trigger-copy">
          <span class="user-menu-trigger-name">{{ name }}</span>
          <span class="user-menu-trigger-status">{{ availabilityLabel }}</span>
        </span>
        <LoaderCircleIcon
          v-if="busy"
          class="user-menu-trigger-spinner"
          :size="14"
          aria-hidden="true"
        />
        <ChevronsUpDownIcon
          v-else
          class="user-menu-trigger-chevron"
          :size="14"
          aria-hidden="true"
        />
      </button>
    </template>
    <div
      :id="panelId"
      ref="panel"
      role="dialog"
      :aria-label="t('nav.account')"
      @keydown="onKeydown"
      @focusout="onFocusOut"
    >
      <UserMenuPanel
        :user="user"
        :name="name"
        :status-pending="statusPending"
        :status-error="statusError"
        :theme-mode="theme.mode.value"
        :theme-pending="theme.pending.value"
        :theme-error="theme.error.value"
        :signing-out="signOut.isPending.value"
        @navigate="onNavigate"
        @select-status="availability.mutate($event)"
        @select-theme="theme.select($event)"
        @sign-out="signOut.mutate()"
      />
    </div>
  </NPopover>
</template>

<style scoped>
.user-menu-trigger {
  --trigger-ink: var(--dir-ink, currentColor);
  display: flex;
  align-items: center;
  gap: 9px;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: 44px;
  margin: 0;
  padding: 0 8px 0 6px;
  border: 1px solid color-mix(in srgb, var(--trigger-ink) 11%, transparent);
  border-radius: 8px;
  background: var(--n-color, #fff);
  color: var(--trigger-ink);
  font: inherit;
  text-align: start;
  cursor: pointer;
  transition:
    border-color 120ms ease-out,
    background-color 120ms ease-out;
}

.user-menu-trigger:hover,
.user-menu-trigger--open {
  border-color: color-mix(in srgb, var(--trigger-ink) 24%, transparent);
}

.user-menu-trigger--open {
  background: color-mix(in srgb, var(--trigger-ink) 7%, var(--n-color, #fff));
}

.user-menu-trigger:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: -2px;
}

.user-menu-trigger-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.user-menu-trigger-name,
.user-menu-trigger-status {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-menu-trigger-name {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.3;
}

.user-menu-trigger-status {
  color: color-mix(in srgb, var(--trigger-ink) 72%, transparent);
  font-size: 11px;
  line-height: 1.3;
}

.user-menu-trigger-chevron,
.user-menu-trigger-spinner {
  flex-shrink: 0;
  color: color-mix(in srgb, var(--trigger-ink) 64%, transparent);
}

.user-menu-trigger-spinner {
  animation: user-menu-trigger-spin 800ms linear infinite;
}

@keyframes user-menu-trigger-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (pointer: coarse) {
  .user-menu-trigger {
    height: 48px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .user-menu-trigger {
    transition: none;
  }

  .user-menu-trigger-spinner {
    animation-duration: 2s;
  }
}
</style>
