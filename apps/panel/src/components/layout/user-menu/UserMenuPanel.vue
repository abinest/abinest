<script setup lang="ts">
import { type PublicUser, type UserAvailability } from "@abinest/contracts";
import {
  ClockIcon,
  FolderKanbanIcon,
  LoaderCircleIcon,
  LogOutIcon,
  PuzzleIcon,
  SettingsIcon,
  SlidersHorizontalIcon,
  UserIcon,
  UsersIcon,
} from "@lucide/vue";
import { NText } from "naive-ui";
import { computed, useId, type Component } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink, useRoute } from "vue-router";

import UserMenuAvatar from "@/components/layout/user-menu/UserMenuAvatar.vue";
import UserMenuStatus from "@/components/layout/user-menu/UserMenuStatus.vue";
import UserMenuThemeSwitch from "@/components/layout/user-menu/UserMenuThemeSwitch.vue";
import { type ThemeMode } from "@/stores/theme.store";

const props = defineProps<{
  user: PublicUser | null;
  name: string;
  statusPending: UserAvailability | null;
  statusError: string | null;
  themeMode: ThemeMode;
  themePending: ThemeMode | null;
  themeError: string | null;
  signingOut: boolean;
}>();

const emit = defineEmits<{
  navigate: [];
  selectStatus: [value: UserAvailability];
  selectTheme: [mode: ThemeMode];
  signOut: [];
}>();

interface Destination {
  name: string;
  labelKey: string;
  icon: Component;
  matches: readonly string[];
}

interface Section {
  id: "account" | "work" | "admin";
  labelKey: string;
  items: Destination[];
}

function destination(
  name: string,
  labelKey: string,
  icon: Component,
  matches: readonly string[] = [name],
): Destination {
  return { name, labelKey, icon, matches };
}

const SECTIONS: Section[] = [
  {
    id: "account",
    labelKey: "nav.account",
    items: [
      destination("profile", "profile.menu", UserIcon),
      destination("preferences", "preferences.menu", SettingsIcon),
    ],
  },
  {
    id: "work",
    labelKey: "nav.work",
    items: [
      destination("projects", "nav.projects", FolderKanbanIcon, [
        "projects",
        "project-create",
        "project-detail",
        "project-members",
      ]),
      destination("time", "nav.time", ClockIcon),
    ],
  },
  {
    id: "admin",
    labelKey: "nav.admin",
    items: [
      destination("users", "nav.users", UsersIcon, ["users", "user-detail"]),
      destination("plugins", "nav.plugins", PuzzleIcon, ["plugins", "plugin-detail"]),
      destination("settings", "nav.settings", SlidersHorizontalIcon),
    ],
  },
];

const { t } = useI18n();
const route = useRoute();
const adminLabelId = useId();

const sections = computed(() =>
  SECTIONS.filter((section) => section.id !== "admin" || props.user?.role === "ADMIN"),
);

const roleLabel = computed(() =>
  props.user?.role === "ADMIN" ? t("users.roleAdmin") : t("users.roleUser"),
);

const email = computed(() => props.user?.email ?? "");

function isCurrent(item: Destination): boolean {
  return item.matches.includes(String(route.name));
}

function onLinkClick(event: MouseEvent, navigate: (event: MouseEvent) => unknown): void {
  void navigate(event);
  // The router prevents the default only for clicks it handles; a new-tab click keeps the menu open.
  if (event.defaultPrevented) {
    emit("navigate");
  }
}
</script>

<template>
  <div class="user-menu-panel">
    <div class="user-menu-header">
      <div class="user-menu-identity">
        <UserMenuAvatar :user="user" :size="36" />
        <div class="user-menu-identity-copy">
          <div class="user-menu-identity-line">
            <span class="user-menu-identity-name" :title="name">{{ name }}</span>
            <span class="user-menu-role">{{ roleLabel }}</span>
          </div>
          <span v-if="email !== name" class="user-menu-identity-email" :title="email">
            {{ email }}
          </span>
        </div>
      </div>
      <UserMenuStatus
        :current="user?.availability ?? 'AVAILABLE'"
        :pending="statusPending"
        :error="statusError"
        @select="emit('selectStatus', $event)"
      />
    </div>

    <nav class="user-menu-sections" :aria-label="t('nav.pages')">
      <div
        v-for="section in sections"
        :key="section.id"
        class="user-menu-section"
        :class="`user-menu-section--${section.id}`"
        role="group"
        :aria-label="section.id === 'admin' ? undefined : t(section.labelKey)"
        :aria-labelledby="section.id === 'admin' ? adminLabelId : undefined"
      >
        <span v-if="section.id === 'admin'" :id="adminLabelId" class="user-menu-section-label">
          {{ t(section.labelKey) }}
        </span>
        <RouterLink
          v-for="item in section.items"
          :key="item.name"
          v-slot="{ href, navigate }"
          :to="{ name: item.name }"
          custom
        >
          <a
            class="user-menu-row user-menu-link"
            :href="href"
            :aria-current="isCurrent(item) ? 'page' : undefined"
            @click="onLinkClick($event, navigate)"
          >
            <span class="user-menu-glyph">
              <component :is="item.icon" :size="15" aria-hidden="true" />
            </span>
            <span class="user-menu-row-label">{{ t(item.labelKey) }}</span>
          </a>
        </RouterLink>
      </div>
    </nav>

    <div class="user-menu-footer">
      <NText v-if="themeError" class="user-menu-footer-error" type="error" role="alert">
        {{ themeError }}
      </NText>
      <div class="user-menu-footer-actions">
        <button
          type="button"
          class="user-menu-row user-menu-sign-out"
          :aria-busy="signingOut || undefined"
          :disabled="signingOut"
          @click="emit('signOut')"
        >
          <span class="user-menu-glyph">
            <LoaderCircleIcon
              v-if="signingOut"
              class="user-menu-spinner"
              :size="15"
              aria-hidden="true"
            />
            <LogOutIcon v-else :size="15" aria-hidden="true" />
          </span>
          <span class="user-menu-row-label">{{ t("common.signOut") }}</span>
        </button>
        <UserMenuThemeSwitch
          :mode="themeMode"
          :pending="themePending"
          @select="emit('selectTheme', $event)"
        />
      </div>
    </div>
  </div>
</template>

<style>
.user-menu-panel {
  --menu-row-height: 30px;
  --menu-segment-height: 24px;
}

.user-menu-row {
  display: flex;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: var(--menu-row-height);
  margin: 0;
  padding: 0 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text-color-2);
  font: inherit;
  font-size: 13px;
  line-height: 1.3;
  text-align: start;
  text-decoration: none;
  cursor: pointer;
  transition: background-color 120ms ease-out;
}

.user-menu-row:hover {
  background: var(--hover-color);
  color: var(--text-color-2);
}

.user-menu-row:active {
  background: var(--pressed-color);
}

.user-menu-row:focus-visible {
  outline: 2px solid var(--primary-color);
  outline-offset: -2px;
}

.user-menu-glyph {
  display: inline-flex;
  flex: 0 0 20px;
  align-items: center;
  justify-content: center;
  color: var(--text-color-3);
}

.user-menu-row-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-menu-spinner {
  flex-shrink: 0;
  animation: user-menu-spin 800ms linear infinite;
}

@keyframes user-menu-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (pointer: coarse) {
  .user-menu-panel {
    --menu-row-height: 40px;
    --menu-segment-height: 36px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .user-menu-row {
    transition: none;
  }

  .user-menu-spinner {
    animation-duration: 2s;
  }
}
</style>

<style scoped>
.user-menu-panel {
  box-sizing: border-box;
  width: min(264px, calc(100vw - 16px));
  max-height: calc(100dvh - 72px);
  overflow-y: auto;
  overscroll-behavior: contain;
  border-radius: var(--border-radius);
  background: var(--popover-color);
  scrollbar-width: thin;
  scrollbar-color: color-mix(in srgb, var(--text-color-2) 24%, transparent) transparent;
}

.user-menu-header {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 10px 10px;
}

.user-menu-identity {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding-inline: 2px;
}

.user-menu-identity-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.user-menu-identity-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.user-menu-identity-name,
.user-menu-identity-email {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.user-menu-identity-name {
  min-width: 0;
  color: var(--text-color-2);
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
}

.user-menu-role {
  flex-shrink: 0;
  margin-inline-start: auto;
  padding: 0 6px;
  border-radius: 4px;
  background: var(--hover-color);
  color: var(--text-color-2);
  font-size: 11px;
  line-height: 18px;
}

.user-menu-identity-email {
  color: var(--text-color-3);
  font-size: 12px;
  line-height: 1.35;
}

.user-menu-section {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 4px 6px;
  border-top: 1px solid var(--divider-color);
}

.user-menu-section-label {
  padding: 4px 8px 2px;
  color: var(--text-color-3);
  font-size: 12px;
  line-height: 1.3;
}

.user-menu-link[aria-current="page"] {
  background: color-mix(in srgb, var(--primary-color) 14%, transparent);
  color: var(--text-color-2);
  font-weight: 600;
}

.user-menu-link[aria-current="page"] .user-menu-glyph {
  color: var(--primary-color);
}

/* Pinned so sign out and theme stay reachable when a short viewport scrolls the panel. */
.user-menu-footer {
  position: sticky;
  bottom: 0;
  padding: 6px;
  border-top: 1px solid var(--divider-color);
  background: var(--popover-color);
}

.user-menu-footer-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.user-menu-sign-out {
  flex: 1;
}

.user-menu-sign-out:disabled {
  cursor: wait;
}

.user-menu-footer-error {
  display: block;
  padding: 2px 8px 6px;
  font-size: 12px;
  line-height: 1.4;
}
</style>
