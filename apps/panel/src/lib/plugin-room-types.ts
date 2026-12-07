import type { RoomRendererEntry } from "./panel-plugin-registry";
import type { PluginRoomType } from "@abinest/contracts";

export type PluginRoomChoice = PluginRoomType & {
  entry: RoomRendererEntry;
};

export function pluginRoomChoices(
  types: readonly PluginRoomType[],
  rendererFor: (pluginId: string, type: string) => RoomRendererEntry | undefined,
): PluginRoomChoice[] {
  return types.flatMap((roomType) => {
    const entry = rendererFor(roomType.pluginId, roomType.type);
    return entry ? [{ ...roomType, entry }] : [];
  });
}

/** `hostLabels` are the other choices in the same list; the host's own names stay unmarked. */
export function pluginRoomOptions(
  choices: readonly PluginRoomChoice[],
  hostLabels: readonly string[],
): { label: string; value: string }[] {
  const named = choices.map((choice) => ({
    choice,
    label: choice.entry.ctx.t(choice.entry.renderer.label),
  }));
  const labels = [...hostLabels, ...named.map((item) => item.label)];
  return named.map(({ choice, label }) => ({
    value: choice.entry.id,
    label:
      labels.indexOf(label) === labels.lastIndexOf(label) ? label : `${label} (${choice.pluginId})`,
  }));
}
