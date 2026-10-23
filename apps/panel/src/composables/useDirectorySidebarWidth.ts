import { useLocalStorage } from "@vueuse/core";
import { onUnmounted, ref } from "vue";

const STORAGE_KEY = "abitrack.directorySidebarWidth";

export const DIRECTORY_SIDEBAR_DEFAULT_WIDTH = 240;
export const DIRECTORY_SIDEBAR_MIN_WIDTH = 200;
export const DIRECTORY_SIDEBAR_MAX_WIDTH = 480;

function clampWidth(value: number): number {
  return Math.min(
    DIRECTORY_SIDEBAR_MAX_WIDTH,
    Math.max(DIRECTORY_SIDEBAR_MIN_WIDTH, Math.round(value)),
  );
}

function readStoredWidth(): number {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw === null) {
    return DIRECTORY_SIDEBAR_DEFAULT_WIDTH;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? clampWidth(parsed) : DIRECTORY_SIDEBAR_DEFAULT_WIDTH;
}

/** Directory sider width (px), drag-resized and persisted locally. */
export function useDirectorySidebarWidth() {
  const width = useLocalStorage(STORAGE_KEY, readStoredWidth());
  const isResizing = ref(false);

  let startX = 0;
  let startWidth = 0;

  function onPointerMove(event: PointerEvent): void {
    width.value = clampWidth(startWidth + (event.clientX - startX));
  }

  function stopResize(): void {
    if (!isResizing.value) {
      return;
    }
    isResizing.value = false;
    document.body.classList.remove("is-directory-resizing");
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", stopResize);
    window.removeEventListener("pointercancel", stopResize);
  }

  function startResize(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    isResizing.value = true;
    startX = event.clientX;
    startWidth = width.value;
    document.body.classList.add("is-directory-resizing");
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", stopResize);
    window.addEventListener("pointercancel", stopResize);
  }

  function resetWidth(): void {
    width.value = DIRECTORY_SIDEBAR_DEFAULT_WIDTH;
  }

  onUnmounted(stopResize);

  return { width, isResizing, startResize, resetWidth };
}
