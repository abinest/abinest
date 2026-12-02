<script setup lang="ts">
import { NModal } from "naive-ui";
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { onBeforeRouteLeave, onBeforeRouteUpdate, type RouteLocationNormalized } from "vue-router";

import { type SaveBarEntry } from "@/composables/useSettingsSaveBar";
import { useAuthStore } from "@/stores/auth.store";

const props = defineProps<{ drafts: Set<SaveBarEntry> }>();

const FORCED_ROUTES = new Set(["password-expired", "verify-email"]);

const { t } = useI18n();
const auth = useAuthStore();
const asking = ref(false);
let answer: ((discard: boolean) => void) | null = null;

const unsaved = () => [...props.drafts].filter((draft) => draft.dirty.value);

function settle(discard: boolean): void {
  if (discard) {
    // Visited tabs stay mounted, so their drafts would otherwise survive the switch.
    for (const draft of unsaved()) {
      draft.reset();
    }
  }
  asking.value = false;
  answer?.(discard);
  answer = null;
}

function confirmLeave(to: RouteLocationNormalized): boolean | Promise<boolean> {
  // Logout and the account redirects cannot be refused.
  const forced = !auth.isAuthenticated || FORCED_ROUTES.has(String(to.name));
  if (forced || unsaved().length === 0) {
    return true;
  }
  answer?.(false);
  asking.value = true;
  return new Promise((resolve) => {
    answer = resolve;
  });
}

function onBeforeUnload(event: BeforeUnloadEvent): void {
  if (unsaved().length > 0) {
    event.preventDefault();
    event.returnValue = "";
  }
}

onBeforeRouteLeave(confirmLeave);
onBeforeRouteUpdate(confirmLeave);
onMounted(() => globalThis.addEventListener("beforeunload", onBeforeUnload));
onBeforeUnmount(() => globalThis.removeEventListener("beforeunload", onBeforeUnload));
</script>

<template>
  <NModal
    :show="asking"
    preset="dialog"
    type="warning"
    :title="t('systemSettings.unsaved.title')"
    :content="t('systemSettings.unsaved.content')"
    :positive-text="t('systemSettings.unsaved.discard')"
    :negative-text="t('systemSettings.unsaved.stay')"
    :closable="false"
    :mask-closable="false"
    :close-on-esc="false"
    @positive-click="settle(true)"
    @negative-click="settle(false)"
  />
</template>
