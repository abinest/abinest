import { type CallParticipant } from "@abinest/contracts";
import { useElementSize } from "@vueuse/core";
import { computed, ref, type Ref, shallowRef, watch } from "vue";

import { layoutCallTiles } from "@/lib/call-tile-layout";
import { type CallTileOrder, nextTileOrder } from "@/lib/call-tile-order";

export interface PagedCallTile {
  participant: CallParticipant;
  self: boolean;
  ringing: boolean;
  speaking: boolean;
  stream: MediaStream | null;
}

export function useCallTilePages<Tile extends PagedCallTile>(
  box: Readonly<Ref<HTMLElement | null>>,
  tiles: Readonly<Ref<readonly Tile[]>>,
  { callId, shared }: { callId: Readonly<Ref<string | null>>; shared: Readonly<Ref<boolean>> },
) {
  const { width, height } = useElementSize(box);
  const ringing = computed(() => tiles.value.filter((tile) => tile.ringing));
  const layout = computed(() =>
    layoutCallTiles({
      width: width.value,
      height: height.value,
      joined: tiles.value.length - ringing.value.length,
      ringing: ringing.value.length,
      shared: shared.value,
    }),
  );
  const paged = computed(() =>
    layout.value.summarise ? tiles.value.filter((tile) => !tile.ringing) : tiles.value,
  );

  const order = shallowRef<CallTileOrder | null>(null);
  let orderedCallId: string | null = null;
  watch(
    [callId, paged, () => layout.value.pageSize],
    ([id, people, pageSize]) => {
      order.value = nextTileOrder(id === orderedCallId ? order.value : null, {
        people: people.map((tile) => ({
          id: tile.participant.user.id,
          self: tile.self,
          ringing: tile.ringing,
        })),
        cameras: new Set(people.filter((tile) => tile.stream).map((t) => t.participant.user.id)),
        speaking: new Set(people.filter((tile) => tile.speaking).map((t) => t.participant.user.id)),
        pageSize,
      });
      orderedCallId = id;
    },
    { immediate: true },
  );

  const page = ref(0);
  const pageCount = computed(() =>
    Math.max(1, Math.ceil(paged.value.length / layout.value.pageSize)),
  );
  watch(pageCount, (count) => {
    page.value = Math.min(page.value, count - 1);
  });
  watch([callId, shared], () => {
    page.value = 0;
  });

  const shown = computed(() => {
    const byId = new Map(paged.value.map((tile) => [tile.participant.user.id, tile]));
    const start = page.value * layout.value.pageSize;
    return (order.value?.ids ?? [])
      .flatMap((id) => byId.get(id) ?? [])
      .slice(start, start + layout.value.pageSize);
  });
  const summarised = computed(() => (layout.value.summarise ? ringing.value : []));

  return { layout, shown, page, pageCount, summarised };
}
