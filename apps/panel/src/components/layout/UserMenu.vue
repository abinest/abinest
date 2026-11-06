<script setup lang="ts">
import { type UserAvailability } from "@app/contracts";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ClockIcon,
  FolderKanbanIcon,
  LogOutIcon,
  UserIcon,
  UsersIcon,
} from "@lucide/vue";
import {
  type DropdownOption,
  NAvatar,
  NButton,
  NDropdown,
  NEllipsis,
  NFlex,
  NIcon,
  NPopover,
  NTag,
  NText,
  useMessage,
} from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, h, nextTick, ref, watch, type Component } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { authApi } from "@/api/auth.api";
import LocaleSwitcher from "@/components/layout/LocaleSwitcher.vue";
import ThemeToggle from "@/components/layout/ThemeToggle.vue";
import PresenceDot from "@/components/presence/PresenceDot.vue";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { useAuthStore } from "@/stores/auth.store";

const emit = defineEmits<{ navigate: [] }>();

const STATUS_OPTIONS = [
  "AVAILABLE",
  "AWAY",
  "BUSY",
  "DO_NOT_DISTURB",
  "INVISIBLE",
] as const satisfies readonly UserAvailability[];

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const message = useMessage();
const { messageFor } = useErrorMessage();
const { user } = storeToRefs(auth);
const signingOut = ref(false);
const avatarFailed = ref(false);
const menuOpen = ref(false);
const statusMenuOpen = ref(false);
const statusBusy = ref<UserAvailability | null>(null);
const statusError = ref<string | null>(null);

const label = computed(() => {
  const name = user.value?.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return user.value?.email ?? "…";
});

const selfAvailability = computed<UserAvailability>(() => user.value?.availability ?? "AVAILABLE");

const availabilityLabel = computed(() => statusLabel(selfAvailability.value));

const triggerAriaLabel = computed(() => `${label.value}, ${availabilityLabel.value}`);

const roleLabel = computed(() =>
  user.value?.role === "ADMIN" ? t("users.roleAdmin") : t("users.roleUser"),
);

function statusLabel(value: UserAvailability): string {
  switch (value) {
    case "AVAILABLE":
      return t("presence.available");
    case "AWAY":
      return t("presence.away");
    case "BUSY":
      return t("presence.busy");
    case "DO_NOT_DISTURB":
      return t("presence.doNotDisturb");
    case "INVISIBLE":
      return t("presence.appearOffline");
  }
}

const person = computed(() => ({
  name: user.value?.name ?? null,
  email: user.value?.email ?? "",
}));

const avatarSrc = computed(() => {
  const stamp = user.value?.avatarUpdatedAt;
  if (stamp == null) {
    return undefined;
  }
  return authApi.avatarUrl("thumb", stamp);
});

watch(avatarSrc, () => {
  avatarFailed.value = false;
});

const projectsSelected = computed(
  () =>
    route.name === "projects" ||
    route.name === "project-create" ||
    route.name === "project-detail" ||
    route.name === "project-members",
);

const usersSelected = computed(() => route.name === "users" || route.name === "user-detail");

const activeMenuKey = computed(() => {
  if (route.name === "profile") {
    return "profile";
  }
  if (projectsSelected.value) {
    return "projects";
  }
  if (route.name === "time") {
    return "time";
  }
  if (usersSelected.value) {
    return "users";
  }
  return null;
});

function destination(key: string, text: string, icon: Component): DropdownOption {
  return {
    key,
    label: text,
    icon: () => h(NIcon, null, { default: () => h(icon) }),
  };
}

function menuProps() {
  return { class: "user-menu-dropdown" };
}

function stopMenuClose(event: Event): void {
  event.stopPropagation();
}

function renderAvatar(size: number) {
  if (avatarSrc.value && !avatarFailed.value) {
    return h(NAvatar, {
      round: true,
      size,
      src: avatarSrc.value,
      objectFit: "cover",
      onError: onAvatarError,
    });
  }
  return h(PersonAvatar, { person: person.value, size });
}

function renderPresenceAvatar(size: number) {
  return h(PresenceIndicator, { selfAvailability: selfAvailability.value }, () =>
    renderAvatar(size),
  );
}

function renderIdentity() {
  const name = user.value?.name?.trim() ?? "";
  const identityLabel = name.length > 0 ? name : (user.value?.email ?? "");
  return h(NFlex, { class: "user-menu-identity", align: "center", size: 12, wrap: false }, () => [
    renderPresenceAvatar(40),
    h("div", { class: "user-menu-identity-copy" }, [
      h(NFlex, { align: "center", size: 6, wrap: false }, () => [
        h(NEllipsis, { class: "user-menu-identity-name" }, () => identityLabel),
        h(
          NTag,
          { bordered: false, size: "small", class: "user-menu-role-tag" },
          () => roleLabel.value,
        ),
      ]),
      h(NEllipsis, { class: "user-menu-identity-email" }, () => user.value?.email ?? ""),
      statusError.value
        ? h(NText, { type: "error", class: "user-menu-status-error" }, () => statusError.value)
        : null,
    ]),
  ]);
}

function renderStatusOption(value: UserAvailability) {
  const active = selfAvailability.value === value;
  const busy = statusBusy.value != null;
  return h(
    "button",
    {
      type: "button",
      class: [
        "user-menu-status-option",
        active ? "user-menu-status-option--active" : null,
        busy ? "user-menu-status-option--disabled" : null,
      ],
      disabled: busy,
      onClick: (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        if (!busy) {
          void setAvailability(value);
        }
      },
    },
    [
      h(PresenceDot, { status: value, size: 8 }),
      h("span", { class: "user-menu-status-option-label" }, statusLabel(value)),
      active
        ? h(NIcon, { class: "user-menu-status-option-check", size: 14 }, () => h(CheckIcon))
        : h("span", { class: "user-menu-status-option-check-spacer" }),
    ],
  );
}

function renderStatusPicker() {
  return h(
    "div",
    {
      class: "user-menu-status",
      onClick: stopMenuClose,
      onMousedown: stopMenuClose,
    },
    [
      h(
        NPopover,
        {
          show: statusMenuOpen.value,
          trigger: "click",
          placement: "left-start",
          showArrow: false,
          to: "body",
          "onUpdate:show": (show: boolean) => {
            statusMenuOpen.value = show;
          },
        },
        {
          trigger: () =>
            h(
              "button",
              {
                type: "button",
                class: "user-menu-status-trigger",
                disabled: statusBusy.value != null,
                "aria-haspopup": "menu",
                "aria-expanded": statusMenuOpen.value,
              },
              [
                h(PresenceDot, { status: selfAvailability.value, size: 8 }),
                h("span", { class: "user-menu-status-trigger-copy" }, [
                  h("span", { class: "user-menu-status-trigger-title" }, t("presence.status")),
                  h("span", { class: "user-menu-status-trigger-value" }, availabilityLabel.value),
                ]),
                h(NIcon, { class: "user-menu-status-trigger-chevron", size: 14 }, () =>
                  h(ChevronRightIcon),
                ),
              ],
            ),
          default: () =>
            h(
              "div",
              {
                class: "user-menu-status-panel",
                role: "menu",
                "aria-label": t("presence.status"),
              },
              STATUS_OPTIONS.map((value) => renderStatusOption(value)),
            ),
        },
      ),
    ],
  );
}

const options = computed<DropdownOption[]>(() => {
  const groups: DropdownOption[] = [
    {
      key: "group-account",
      type: "group",
      label: t("nav.account"),
      children: [destination("profile", t("profile.menu"), UserIcon)],
    },
    {
      key: "group-work",
      type: "group",
      label: t("nav.work"),
      children: [
        destination("projects", t("nav.projects"), FolderKanbanIcon),
        destination("time", t("nav.time"), ClockIcon),
      ],
    },
  ];

  if (user.value?.role === "ADMIN") {
    groups.push({
      key: "group-admin",
      type: "group",
      label: t("nav.admin"),
      children: [destination("users", t("nav.users"), UsersIcon)],
    });
  }

  return [
    {
      key: "account",
      type: "render",
      render: renderIdentity,
    },
    { key: "identity-divider", type: "divider" },
    {
      key: "status-picker",
      type: "render",
      render: renderStatusPicker,
    },
    { key: "status-divider", type: "divider" },
    ...groups,
    {
      key: "preferences-controls",
      type: "render",
      render: () =>
        h(
          "div",
          {
            class: "user-menu-pref",
            onClick: stopMenuClose,
            onMousedown: stopMenuClose,
          },
          [
            h(NText, { depth: "3", class: "user-menu-pref-label" }, () => t("nav.preferences")),
            h(NFlex, { align: "center", size: 8 }, () => [h(ThemeToggle), h(LocaleSwitcher)]),
          ],
        ),
    },
    { key: "sign-out-divider", type: "divider" },
    {
      key: "sign-out",
      label: t("common.signOut"),
      icon: () => h(NIcon, null, { default: () => h(LogOutIcon) }),
    },
  ];
});

async function setAvailability(availability: UserAvailability): Promise<void> {
  statusBusy.value = availability;
  statusError.value = null;
  menuOpen.value = true;
  try {
    const next = await authApi.updateAvailability({ availability });
    auth.setUser(next);
    statusMenuOpen.value = false;
    message.success(t("presence.updated"));
  } catch (error) {
    statusError.value = messageFor(error);
  } finally {
    statusBusy.value = null;
    await nextTick();
    menuOpen.value = true;
  }
}

watch(menuOpen, (open) => {
  if (!open) {
    statusMenuOpen.value = false;
  }
});

async function signOut(): Promise<void> {
  signingOut.value = true;
  try {
    await auth.logout();
    message.success(t("auth.signedOut"));
    await router.push({ name: "login" });
  } finally {
    signingOut.value = false;
  }
}

function onAvatarError(): void {
  avatarFailed.value = true;
}

function onSelect(key: string): void {
  if (key === "sign-out") {
    void signOut();
    return;
  }
  if (key === "profile" || key === "projects" || key === "time" || key === "users") {
    void router.push({ name: key });
    emit("navigate");
  }
}
</script>

<template>
  <NDropdown
    v-model:show="menuOpen"
    trigger="click"
    placement="top-start"
    :value="activeMenuKey"
    :options="options"
    :menu-props="menuProps"
    @select="onSelect"
  >
    <NButton
      class="user-menu-trigger"
      :class="{ 'user-menu-trigger--open': menuOpen }"
      quaternary
      block
      :loading="signingOut || statusBusy != null"
      :aria-label="triggerAriaLabel"
      aria-haspopup="menu"
      :aria-expanded="menuOpen"
    >
      <NFlex class="user-menu-trigger-row" align="center" :size="8" :wrap="false">
        <PresenceIndicator class="user-menu-trigger-avatar" :self-availability="selfAvailability">
          <NAvatar
            v-if="avatarSrc && !avatarFailed"
            round
            :size="32"
            :src="avatarSrc"
            object-fit="cover"
            @error="onAvatarError"
          />
          <PersonAvatar v-else :person="person" :size="32" />
        </PresenceIndicator>
        <div class="user-menu-trigger-copy">
          <NEllipsis class="user-menu-name">{{ label }}</NEllipsis>
          <NText class="user-menu-role" depth="3">{{ roleLabel }}</NText>
        </div>
        <NIcon
          class="user-menu-chevron"
          :class="{ 'user-menu-chevron--open': menuOpen }"
          aria-hidden="true"
        >
          <ChevronDownIcon />
        </NIcon>
      </NFlex>
    </NButton>
  </NDropdown>
</template>

<style scoped>
.user-menu-trigger {
  justify-content: flex-start;
  height: auto;
  min-height: 48px;
  padding: 6px 8px;
  transition: background-color 160ms ease-out;
}

.user-menu-trigger--open {
  background-color: color-mix(in srgb, var(--primary-color) 10%, transparent);
}

.user-menu-trigger :deep(.n-button__content) {
  width: 100%;
  min-width: 0;
  justify-content: flex-start;
}

.user-menu-trigger-row {
  width: 100%;
  min-width: 0;
}

.user-menu-trigger-avatar {
  flex-shrink: 0;
}

.user-menu-trigger-copy {
  flex: 1 1 0;
  min-width: 0;
  overflow: hidden;
  text-align: start;
}

.user-menu-name {
  display: block;
  width: 100%;
  overflow: hidden;
  font-weight: 600;
  line-height: 1.25;
  color: var(--n-text-color);
}

.user-menu-role {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  line-height: 1.2;
}

.user-menu-chevron {
  flex-shrink: 0;
  opacity: 0.56;
  transition:
    transform 160ms ease-out,
    opacity 160ms ease-out;
}

.user-menu-trigger:hover .user-menu-chevron,
.user-menu-trigger--open .user-menu-chevron {
  opacity: 1;
}

.user-menu-chevron--open {
  transform: rotate(180deg);
}

/* Menu content is teleported, so these classes sit outside this component's DOM. */
:global(.user-menu-dropdown) {
  width: min(272px, calc(100vw - 24px));
}

:global(.user-menu-identity) {
  padding: 10px 8px;
  border-radius: var(--n-border-radius);
}

:global(.user-menu-identity-copy) {
  flex: 1;
  min-width: 0;
}

:global(.user-menu-identity-name) {
  min-width: 0;
  font-weight: 600;
  color: var(--n-text-color);
}

:global(.user-menu-role-tag) {
  flex-shrink: 0;
}

:global(.user-menu-identity-email) {
  display: block;
  margin-top: 3px;
  color: var(--n-group-header-text-color);
  font-size: 12px;
  line-height: 1.3;
}

:global(.user-menu-status-error) {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.3;
}

:global(.user-menu-status) {
  padding: 2px 4px;
}

:global(.user-menu-status-trigger) {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  margin: 0;
  padding: 8px 10px;
  border: 0;
  border-radius: var(--n-border-radius);
  background: transparent;
  color: inherit;
  text-align: start;
  cursor: pointer;
}

:global(.user-menu-status-trigger:hover),
:global(.user-menu-status-trigger:focus-visible) {
  background: color-mix(in srgb, var(--primary-color) 10%, transparent);
  outline: none;
}

:global(.user-menu-status-trigger:disabled) {
  cursor: wait;
  opacity: 0.72;
}

:global(.user-menu-status-trigger-copy) {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

:global(.user-menu-status-trigger-title) {
  font-size: 12px;
  line-height: 1.2;
  color: var(--n-group-header-text-color);
}

:global(.user-menu-status-trigger-value) {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.25;
  color: var(--n-text-color);
}

:global(.user-menu-status-trigger-chevron) {
  flex-shrink: 0;
  color: var(--n-text-color);
  transition: color 160ms ease-out;
}

:global(.user-menu-status-trigger:hover .user-menu-status-trigger-chevron),
:global(.user-menu-status-trigger:focus-visible .user-menu-status-trigger-chevron) {
  color: var(--primary-color);
}

:global(.user-menu-status-panel) {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 188px;
  padding: 6px;
}

:global(.user-menu-status-option) {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  margin: 0;
  padding: 8px 10px;
  border: 0;
  border-radius: var(--n-border-radius);
  background: transparent;
  color: inherit;
  text-align: start;
  cursor: pointer;
}

:global(.user-menu-status-option:hover),
:global(.user-menu-status-option:focus-visible) {
  background: color-mix(in srgb, var(--primary-color) 10%, transparent);
  outline: none;
}

:global(.user-menu-status-option--active) {
  font-weight: 600;
}

:global(.user-menu-status-option--disabled),
:global(.user-menu-status-option:disabled) {
  cursor: wait;
  opacity: 0.72;
}

:global(.user-menu-status-option-label) {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  line-height: 1.25;
}

:global(.user-menu-status-option-check),
:global(.user-menu-status-option-check-spacer) {
  flex-shrink: 0;
  width: 14px;
  height: 14px;
}

:global(.user-menu-pref) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 6px 12px 8px;
}

:global(.user-menu-pref-label) {
  font-size: calc(var(--n-font-size) - 1px);
  color: var(--n-group-header-text-color);
}
</style>
