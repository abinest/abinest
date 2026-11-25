import { ref } from "vue";

/** One dialog for the signed-in shell, shared by the toolbar icon and the shortcut. */
const open = ref(false);

export function useShellSearch() {
  function setOpen(value: boolean): void {
    open.value = value;
  }

  function toggle(): void {
    open.value = !open.value;
  }

  return { open, setOpen, toggle };
}
