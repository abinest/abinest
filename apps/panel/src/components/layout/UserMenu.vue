<script setup lang="ts">
import {
  CheckIcon,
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

function destination(
  key: string,
  text: string,
  icon: Component,
  selected: boolean,
): DropdownOption {
  return {
    key,
    label: text,
    icon: () => h(NIcon, null, { default: () => h(icon) }),
    ...(selected ? { extra: () => h(NIcon, null, { default: () => h(CheckIcon) }) } : {}),
  };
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
  const lines = [
    ...(name.length > 0 ? [h(NText, { strong: true }, () => name)] : []),
    h(NText, { depth: "3" }, () => user.value?.email ?? ""),
    h(NText, { depth: "3" }, () => roleLabel.value),
  ];
  return h(NFlex, { class: "user-menu-identity", align: "center", size: 10, wrap: false }, () => [
    renderAvatar(36),
    h(NFlex, { vertical: true, size: 0 }, () => lines),
  ]);
}

const options = computed<DropdownOption[]>(() => {
  const groups: DropdownOption[] = [
    {
      key: "group-account",
      type: "group",
      label: t("nav.account"),
      children: [destination("profile", t("profile.menu"), UserIcon, route.name === "profile")],
    },
    {
      key: "group-work",
      type: "group",
      label: t("nav.work"),
      children: [
        destination("projects", t("nav.projects"), FolderKanbanIcon, projectsSelected.value),
        destination("time", t("nav.time"), ClockIcon, route.name === "time"),
      ],
    },
  ];

  if (user.value?.role === "ADMIN") {
    groups.push({
      key: "group-admin",
      type: "group",
      label: t("nav.admin"),
      children: [destination("users", t("nav.users"), UsersIcon, usersSelected.value)],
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
      type: "render",
      render: () =>
        h(
          NButton,
          {
            class: "user-menu-sign-out",
            type: "error",
            block: true,
            quaternary: true,
            loading: signingOut.value,
            onClick: (event: MouseEvent) => {
              event.stopPropagation();
              void signOut();
            },
          },
          {
            icon: () => h(NIcon, null, { default: () => h(LogOutIcon) }),
            default: () => t("common.signOut"),
          },
        ),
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
  <NDropdown trigger="click" placement="top-start" :options="options" @select="onSelect">
    <NButton class="user-menu-trigger" quaternary block :loading="signingOut" :aria-label="label">
      <NFlex class="user-menu-trigger-row" align="center" :size="8" :wrap="false">
        <NAvatar
          v-if="avatarSrc && !avatarFailed"
          round
          :size="28"
          :src="avatarSrc"
          object-fit="cover"
          @error="onAvatarError"
        />
        <PersonAvatar v-else :person="person" :size="28" />
        <NEllipsis class="user-menu-name">{{ label }}</NEllipsis>
      </NFlex>
    </NButton>
  </NDropdown>
</template>

<style scoped>
.user-menu-trigger {
  justify-content: flex-start;
  height: auto;
  padding-top: 6px;
  padding-bottom: 6px;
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

.user-menu-name {
  flex: 1;
  min-width: 0;
  text-align: start;
}

/* Menu content is teleported, so these classes sit outside this component's DOM. */
:global(.user-menu-identity) {
  padding: 10px 12px 8px;
}

:global(.user-menu-pref) {
  padding: 0 12px 8px;
}

:global(.user-menu-pref-label) {
  display: block;
  padding: 6px 0 2px;
  font-size: calc(var(--n-font-size) - 1px);
  color: var(--n-group-header-text-color);
}

:global(.n-button.user-menu-sign-out) {
  width: 100%;
  margin-bottom: -4px;
  border-radius: 0 0 var(--n-border-radius) var(--n-border-radius);
}
</style>
