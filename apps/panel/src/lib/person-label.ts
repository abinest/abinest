export function personLabel(person: { name: string | null; email: string }): string {
  const name = person.name?.trim() ?? "";
  return name.length > 0 ? name : person.email;
}
