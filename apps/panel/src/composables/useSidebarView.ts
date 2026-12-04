import { useLocalStorage } from "@vueuse/core";
import { computed } from "vue";

export const SIDEBAR_VIEWS = ["directory", "mentions", "notifications"] as const;

export type SidebarView = (typeof SIDEBAR_VIEWS)[number];

export const SIDEBAR_VIEW_STORAGE_KEY = "abinest.sidebarView";

function isSidebarView(value: unknown): value is SidebarView {
  return SIDEBAR_VIEWS.some((candidate) => candidate === value);
}

// Not synced across tabs: switching views in one window must not move another window's side bar.
const stored = useLocalStorage<string>(SIDEBAR_VIEW_STORAGE_KEY, "directory", {
  listenToStorageChanges: false,
});

const view = computed<SidebarView>(() =>
  isSidebarView(stored.value) ? stored.value : "directory",
);

export function useSidebarView() {
  function select(next: SidebarView): void {
    stored.value = next;
  }

  return { view, select };
}

export function sidebarTabId(idBase: string, view: SidebarView): string {
  return `${idBase}-tab-${view}`;
}

export function sidebarPanelId(idBase: string, view: SidebarView): string {
  return `${idBase}-panel-${view}`;
}
