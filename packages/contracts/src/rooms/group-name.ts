const GROUP_NAME_VISIBLE_PARTICIPANTS = 3;

export interface GroupNamePerson {
  id: string;
  email: string;
  name: string | null;
}

function personLabel(person: GroupNamePerson): string {
  const name = person.name?.trim() ?? "";
  return name.length > 0 ? name : person.email;
}

function compareRosterOrder(left: GroupNamePerson, right: GroupNamePerson): number {
  if (left.name !== right.name) {
    if (left.name === null) {
      return 1;
    }
    if (right.name === null) {
      return -1;
    }
    const byName = left.name.localeCompare(right.name);
    if (byName !== 0) {
      return byName;
    }
  }
  return left.email.localeCompare(right.email) || left.id.localeCompare(right.id);
}

export function derivedGroupName(
  participants: readonly GroupNamePerson[],
  callerId: string,
): string {
  const ordered = [...participants].sort(compareRosterOrder);
  const others = ordered.filter((person) => person.id !== callerId);
  if (others.length === 0) {
    const self = ordered.find((person) => person.id === callerId);
    return self ? personLabel(self) : "";
  }
  const shown = others.slice(0, GROUP_NAME_VISIBLE_PARTICIPANTS).map(personLabel);
  const hidden = others.length - shown.length;
  return hidden > 0 ? `${shown.join(", ")} +${hidden}` : shown.join(", ");
}
