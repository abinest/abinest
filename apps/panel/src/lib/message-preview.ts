/** First-line edit/banner preview with `@<user:id>` resolved to display labels. */
export function firstLineMessagePreview(
  value: string,
  labels: Readonly<Record<string, string>> = {},
): string {
  const withLabels = value.replace(/@<user:([^>\s]+)>/g, (_match, userId: string) => {
    const label = labels[userId]?.trim();
    return `@${label && label.length > 0 ? label : userId}`;
  });
  const line = withLabels.trim().split(/\r?\n/, 1)[0] ?? "";
  return line.length > 80 ? `${line.slice(0, 80)}…` : line;
}
