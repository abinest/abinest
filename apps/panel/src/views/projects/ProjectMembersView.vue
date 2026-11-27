<script setup lang="ts">
import {
  type JoinToken,
  type JoinTokenStatus,
  type MembershipRole,
  type ProjectMember,
} from "@abinest/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import {
  type DataTableColumns,
  NButton,
  NDataTable,
  NFlex,
  NModal,
  NPopconfirm,
  NSelect,
  NText,
  useMessage,
} from "naive-ui";
import { computed, h, ref } from "vue";
import { useI18n } from "vue-i18n";
import { RouterLink, useRoute, useRouter } from "vue-router";

import { projectsApi } from "@/api/projects.api";
import { queryKeys } from "@/api/query-keys";
import PageTitle from "@/components/page-title/PageTitle.vue";
import PresenceIndicator from "@/components/presence/PresenceIndicator.vue";
import ProjectInviteDialog from "@/components/projects/ProjectInviteDialog.vue";
import PersonAvatar from "@/components/rooms/PersonAvatar.vue";
import { useErrorMessage } from "@/composables/useErrorMessage";
import { joinUrl } from "@/lib/join-url";

const { t, locale } = useI18n();
const route = useRoute();
const router = useRouter();
const queryClient = useQueryClient();
const message = useMessage();
const { messageFor } = useErrorMessage();

const slug = computed(() => String(route.params.slug));
const inviteOpen = ref(false);
const invitesOpen = ref(false);
const revokeError = ref<string | null>(null);
const copyError = ref<string | null>(null);
const roleError = ref<string | null>(null);
const removeError = ref<string | null>(null);
const revokingId = ref<string | null>(null);
const updatingUserId = ref<string | null>(null);
const removingUserId = ref<string | null>(null);

const membersQuery = useQuery({
  queryKey: computed(() => queryKeys.projects.members(slug.value)),
  queryFn: () => projectsApi.listMembers(slug.value),
});

const tokensQuery = useQuery({
  queryKey: computed(() => queryKeys.projects.joinTokens(slug.value)),
  queryFn: () => projectsApi.listJoinTokens(slug.value),
  enabled: computed(() => membersQuery.isSuccess.value),
});

const roleOptions = computed(() => [
  { value: "ADMIN" as const, label: t("projects.roleAdmin") },
  { value: "MEMBER" as const, label: t("projects.roleMember") },
]);

const roleMutation = useMutation({
  mutationFn: (input: { userId: string; role: MembershipRole }) =>
    projectsApi.updateMemberRole(slug.value, input.userId, { role: input.role }),
  onSuccess: async () => {
    roleError.value = null;
    message.success(t("projects.roleUpdated"));
    await queryClient.invalidateQueries({ queryKey: queryKeys.projects.members(slug.value) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.projects.list });
    await queryClient.invalidateQueries({ queryKey: queryKeys.projects.detail(slug.value) });
  },
  onError: (error) => {
    roleError.value = messageFor(error);
  },
});

const removeMutation = useMutation({
  mutationFn: (userId: string) => projectsApi.removeMember(slug.value, userId),
  onSuccess: async () => {
    removeError.value = null;
    message.success(t("projects.memberRemoved"));
    await queryClient.invalidateQueries({ queryKey: queryKeys.projects.members(slug.value) });
  },
  onError: (error) => {
    removeError.value = messageFor(error);
  },
});

const revokeMutation = useMutation({
  mutationFn: (tokenId: string) => projectsApi.revokeJoinToken(slug.value, tokenId),
  onSuccess: async () => {
    revokeError.value = null;
    message.success(t("projects.joinTokenRevoked"));
    await queryClient.invalidateQueries({ queryKey: queryKeys.projects.joinTokens(slug.value) });
  },
  onError: (error) => {
    revokeError.value = messageFor(error);
  },
});

function statusLabel(status: JoinTokenStatus): string {
  if (status === "active") {
    return t("projects.statusActive");
  }
  if (status === "expired") {
    return t("projects.statusExpired");
  }
  return t("projects.statusRevoked");
}

function formatExpiry(value: string | null): string {
  if (!value) {
    return t("projects.unlimited");
  }
  return new Intl.DateTimeFormat(locale.value, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

async function copyLink(token: string): Promise<void> {
  copyError.value = null;
  try {
    await navigator.clipboard.writeText(joinUrl(router, token));
    message.success(t("projects.copied"));
  } catch {
    copyError.value = t("errors.unknown");
  }
}

function removeMember(userId: string): void {
  removeError.value = null;
  removingUserId.value = userId;
  removeMutation.mutate(userId);
}

function changeRole(userId: string, current: MembershipRole, value: string): void {
  if ((value !== "ADMIN" && value !== "MEMBER") || value === current) {
    return;
  }
  roleError.value = null;
  updatingUserId.value = userId;
  roleMutation.mutate({ userId, role: value });
}

const memberColumns = computed<DataTableColumns<ProjectMember>>(() => [
  {
    title: t("presence.status"),
    key: "presence",
    width: 56,
    render: (row) =>
      h(PresenceIndicator, { userId: row.userId }, () =>
        h(PersonAvatar, {
          person: {
            id: row.userId,
            name: row.name,
            email: row.email,
          },
          size: 24,
        }),
      ),
  },
  { title: t("common.email"), key: "email" },
  {
    title: t("projects.role"),
    key: "role",
    render: (row) =>
      h(NSelect, {
        class: "member-role-select",
        value: row.role,
        options: roleOptions.value,
        size: "small",
        loading: roleMutation.isPending.value && updatingUserId.value === row.userId,
        "onUpdate:value": (value: string) => {
          changeRole(row.userId, row.role, value);
        },
      }),
  },
  {
    title: t("projects.actions"),
    key: "actions",
    render: (row) =>
      row.role === "MEMBER"
        ? h(
            NPopconfirm,
            { onPositiveClick: () => removeMember(row.userId) },
            {
              trigger: () =>
                h(
                  NButton,
                  {
                    size: "small",
                    type: "error",
                    loading: removeMutation.isPending.value && removingUserId.value === row.userId,
                  },
                  () => t("projects.removeMember"),
                ),
              default: () => t("projects.removeMemberConfirm"),
            },
          )
        : null,
  },
]);

const tokenColumns = computed<DataTableColumns<JoinToken>>(() => [
  {
    title: t("projects.joinUrl"),
    key: "token",
    render: (row) => joinUrl(router, row.token),
  },
  {
    title: t("projects.expiresAt"),
    key: "expiresAt",
    render: (row) => formatExpiry(row.expiresAt),
  },
  {
    title: t("projects.status"),
    key: "status",
    render: (row) => statusLabel(row.status),
  },
  {
    title: t("projects.actions"),
    key: "actions",
    render: (row) =>
      h(NFlex, { size: "small" }, () => [
        h(NButton, { size: "small", onClick: () => void copyLink(row.token) }, () =>
          t("projects.copy"),
        ),
        row.status === "active"
          ? h(
              NButton,
              {
                size: "small",
                loading: revokeMutation.isPending.value && revokingId.value === row.id,
                onClick: () => {
                  revokingId.value = row.id;
                  revokeMutation.mutate(row.id);
                },
              },
              () => t("projects.revokeJoinToken"),
            )
          : null,
      ]),
  },
]);
</script>

<template>
  <NFlex vertical>
    <PageTitle :title="t('projects.membersTitle')">
      <template #leading>
        <RouterLink :to="{ name: 'projects' }">{{ t("projects.back") }}</RouterLink>
      </template>
    </PageTitle>

    <NText v-if="membersQuery.isError.value" type="error">
      {{ messageFor(membersQuery.error.value) }}
    </NText>
    <NText v-else-if="membersQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
    <template v-else>
      <NFlex>
        <NButton type="primary" @click="inviteOpen = true">
          {{ t("projects.createJoinToken") }}
        </NButton>
        <NButton @click="invitesOpen = true">
          {{ t("projects.invites") }}
        </NButton>
      </NFlex>

      <ProjectInviteDialog v-model:show="inviteOpen" :project-slug="slug" />

      <NModal
        v-model:show="invitesOpen"
        class="invites-modal"
        preset="card"
        :title="t('projects.invites')"
      >
        <NFlex vertical>
          <NText v-if="tokensQuery.isError.value" type="error">
            {{ messageFor(tokensQuery.error.value) }}
          </NText>
          <NText v-else-if="tokensQuery.isPending.value" depth="3">{{ t("common.loading") }}</NText>
          <NDataTable
            v-else
            :columns="tokenColumns"
            :data="tokensQuery.data.value?.data ?? []"
            :bordered="true"
          >
            <template #empty>{{ t("projects.emptyJoinTokens") }}</template>
          </NDataTable>
          <NText v-if="revokeError" type="error">{{ revokeError }}</NText>
          <NText v-if="copyError" type="error">{{ copyError }}</NText>
        </NFlex>
      </NModal>

      <NText v-if="roleError" type="error">{{ roleError }}</NText>
      <NText v-if="removeError" type="error">{{ removeError }}</NText>
      <NDataTable
        :columns="memberColumns"
        :data="membersQuery.data.value?.data ?? []"
        :bordered="true"
      >
        <template #empty>{{ t("projects.emptyMembers") }}</template>
      </NDataTable>
    </template>
  </NFlex>
</template>

<style scoped>
.member-role-select {
  min-width: 9rem;
}

:global(.invites-modal) {
  width: 60%;
}
</style>
