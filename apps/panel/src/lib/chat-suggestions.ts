import { type DirectoryDirectRoom, type Person } from "@abinest/contracts";

const SUGGESTION_LIMIT = 20;

/** One-to-one peers come first because they are the likeliest next message. */
export function chatSuggestions(rooms: DirectoryDirectRoom[], callerId: string): Person[] {
  const direct = rooms.flatMap((room) => (room.kind === "PRIVATE" ? [room.otherUser] : []));
  const grouped = rooms.flatMap((room) => (room.kind === "GROUP" ? room.participants : []));
  const people = new Map<string, Person>();

  for (const author of [...direct, ...grouped]) {
    if (author.id !== callerId && !people.has(author.id)) {
      people.set(author.id, author);
    }
  }

  return [...people.values()].slice(0, SUGGESTION_LIMIT);
}

export function matchesPerson(person: Person, term: string): boolean {
  const needle = term.toLocaleLowerCase();
  return [person.name ?? "", person.email].some((value) =>
    value.toLocaleLowerCase().includes(needle),
  );
}
