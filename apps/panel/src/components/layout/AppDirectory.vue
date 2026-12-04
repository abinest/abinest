<script setup lang="ts">
import { useId } from "vue";

import DirectoryCallBanner from "@/components/call/DirectoryCallBanner.vue";
import AppName from "@/components/layout/AppName.vue";
import ActivityRail from "@/components/layout/directory/ActivityRail.vue";
import DirectoryFooter from "@/components/layout/DirectoryFooter.vue";
import DirectorySearch from "@/components/layout/DirectorySearch.vue";
import DirectoryView from "@/components/layout/DirectoryView.vue";
import MentionsView from "@/components/layout/MentionsView.vue";
import NotificationsView from "@/components/layout/NotificationsView.vue";
import { sidebarPanelId, sidebarTabId, useSidebarView } from "@/composables/useSidebarView";

const emit = defineEmits<{ navigate: [] }>();

const idBase = useId();
const { view } = useSidebarView();

function onNavigate(): void {
  emit("navigate");
}
</script>

<template>
  <div class="app-directory">
    <ActivityRail :id-base="idBase" />
    <div class="app-directory-sidebar">
      <div class="app-directory-masthead">
        <div class="app-directory-brand">
          <span class="app-directory-name"><AppName /></span>
        </div>
        <DirectorySearch />
      </div>
      <!-- Stays mounted so expansion, edit mode and the archive toggle survive a view switch. -->
      <DirectoryView
        v-show="view === 'directory'"
        :id="sidebarPanelId(idBase, 'directory')"
        role="tabpanel"
        :aria-labelledby="sidebarTabId(idBase, 'directory')"
        @navigate="onNavigate"
      />
      <MentionsView
        v-if="view === 'mentions'"
        :id="sidebarPanelId(idBase, 'mentions')"
        role="tabpanel"
        :aria-labelledby="sidebarTabId(idBase, 'mentions')"
        @navigate="onNavigate"
      />
      <NotificationsView
        v-if="view === 'notifications'"
        :id="sidebarPanelId(idBase, 'notifications')"
        role="tabpanel"
        :aria-labelledby="sidebarTabId(idBase, 'notifications')"
      />
      <DirectoryCallBanner @navigate="onNavigate" />
      <DirectoryFooter @navigate="onNavigate" />
    </div>
  </div>
</template>

<style>
:root {
  --dir-rail-width: 44px;
}

.app-directory,
.directory-tree {
  --dir-row-height: 30px;
  --dir-action-size: 24px;
  --dir-radius: 6px;
}

@media (pointer: coarse) {
  :root {
    --dir-rail-width: 52px;
  }

  .app-directory,
  .directory-tree {
    --dir-row-height: 40px;
    --dir-action-size: 36px;
  }
}
</style>

<style scoped>
.app-directory {
  display: flex;
  height: 100%;
  background: var(--card-color);
}

.app-directory :deep(svg) {
  flex-shrink: 0;
}

.app-directory ::selection {
  background: color-mix(in srgb, var(--primary-color) 28%, transparent);
}

.app-directory-sidebar {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.app-directory-masthead {
  display: flex;
  flex-shrink: 0;
  flex-direction: column;
  gap: 8px;
  padding: 10px 8px;
  border-bottom: 1px solid var(--divider-color);
}

.app-directory-brand {
  display: flex;
  align-items: center;
  min-height: 28px;
  padding-inline: 8px 3px;
}

.app-directory-name {
  display: flex;
  flex: 1;
  min-width: 0;
  color: var(--text-color-2);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.02em;
}
</style>
