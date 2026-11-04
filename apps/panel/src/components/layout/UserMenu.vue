<script setup lang="ts">
import {
  ChevronDownIcon,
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
  NTag,
  NText,
  useMessage,
} from "naive-ui";
import { storeToRefs } from "pinia";
import { computed, h, ref, watch, type Component } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";

import { authApi } from "@/api/auth.api";
import LocaleSwitcher from "@/components/layout/LocaleSwitcher.vue";
import ThemeToggle from "@/components/layout/ThemeToggle.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useAuthStore } from "@/stores/auth.store";

const emit = defineEmits<{ navigate: [] }>();

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const message = useMessage();
const { user } = storeToRefs(auth);
const signingOut = ref(false);
const avatarFailed = ref(false);
const menuOpen = ref(false);

const label = computed(() => {
  const name = user.value?.name?.trim() ?? "";
  if (name.length > 0) {
    return name;
  }
  return user.value?.email ?? "…";
});

const roleLabel = computed(() =>
  user.value?.role === "ADMIN" ? t("users.roleAdmin") : t("users.roleUser"),
);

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

function renderIdentity() {
  const name = user.value?.name?.trim() ?? "";
  const identityLabel = name.length > 0 ? name : (user.value?.email ?? "");
  return h(NFlex, { class: "user-menu-identity", align: "center", size: 12, wrap: false }, () => [
    renderAvatar(40),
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
    ]),
  ]);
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
      :loading="signingOut"
      :aria-label="label"
      aria-haspopup="menu"
      :aria-expanded="menuOpen"
    >
      <NFlex class="user-menu-trigger-row" align="center" :size="8" :wrap="false">
        <NAvatar
          v-if="avatarSrc && !avatarFailed"
          class="user-menu-trigger-avatar"
          round
          :size="32"
          :src="avatarSrc"
          object-fit="cover"
          @error="onAvatarError"
        />
        <PersonAvatar v-else class="user-menu-trigger-avatar" :person="person" :size="32" />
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
  flex: 1;
  min-width: 0;
  text-align: start;
}

.user-menu-name {
  display: block;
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
