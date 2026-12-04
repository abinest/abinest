export type CallTilePerson = Readonly<{ id: string; self: boolean; ringing: boolean }>;

export type CallTileOrder = Readonly<{
  ids: readonly string[];
  spokeAt: ReadonlyMap<string, number>;
  step: number;
  sortedBy: string;
}>;

export type CallTileOrderInput = Readonly<{
  people: readonly CallTilePerson[];
  cameras: ReadonlySet<string>;
  speaking: ReadonlySet<string>;
  pageSize: number;
}>;

/**
 * Builds on the previous order, so a participant brought forward for speaking stays there until
 * someone else displaces them.
 */
export function nextTileOrder(
  previous: CallTileOrder | null,
  { people, cameras, speaking, pageSize }: CallTileOrderInput,
): CallTileOrder {
  const byId = new Map(people.map((person) => [person.id, person]));
  const rank = (id: string): number => {
    const person = byId.get(id)!;
    if (person.self) {
      return 0;
    }
    if (person.ringing) {
      return 3;
    }
    return cameras.has(id) ? 1 : 2;
  };

  const kept = (previous?.ids ?? []).filter((id) => byId.has(id));
  const known = new Set(kept);
  const added = people.filter((person) => !known.has(person.id)).map((person) => person.id);
  const ids = [...kept, ...added];
  const sortedBy = JSON.stringify([
    ids.filter((id) => cameras.has(id)).sort(),
    ids.filter((id) => byId.get(id)!.ringing).sort(),
  ]);
  if (added.length > 0 || sortedBy !== previous?.sortedBy) {
    ids.sort((left, right) => rank(left) - rank(right));
  }

  let step = previous?.step ?? 0;
  const spokeAt = new Map(previous?.spokeAt);
  const speakers = ids.filter((id) => speaking.has(id));
  if (speakers.length > 0) {
    step += 1;
    for (const id of speakers) {
      spokeAt.set(id, step);
    }
  }

  const lastSpoke = (id: string): number => spokeAt.get(id) ?? 0;
  for (const speaker of speakers) {
    const at = ids.indexOf(speaker);
    if (at < pageSize) {
      continue;
    }
    const [quietest] = ids
      .slice(0, pageSize)
      .filter((id) => !byId.get(id)!.self && !speaking.has(id))
      .sort(
        (left, right) =>
          Number(cameras.has(left)) - Number(cameras.has(right)) ||
          lastSpoke(left) - lastSpoke(right) ||
          ids.indexOf(right) - ids.indexOf(left),
      );
    if (quietest === undefined) {
      break;
    }
    ids[ids.indexOf(quietest)] = speaker;
    ids[at] = quietest;
  }

  return { ids, spokeAt, step, sortedBy };
}
