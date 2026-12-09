import { type RoomPlugin } from "@abinest/contracts";
import { PuzzleIcon } from "@lucide/vue";
import { computed, type Component } from "vue";
import { useI18n } from "vue-i18n";

import { panelSlots } from "@/lib/panel-plugin-registry";

export function usePluginRoomType(plugin: () => RoomPlugin | null) {
  const { t } = useI18n();

  return computed<{ icon: Component; label: string }>(() => {
    const current = plugin();
    const entry = current ? panelSlots.roomRendererFor(current.id, current.type) : undefined;
    return entry
      ? { icon: entry.renderer.icon, label: entry.ctx.t(entry.renderer.label) }
      : { icon: PuzzleIcon, label: t("rooms.pluginRoom") };
  });
}
