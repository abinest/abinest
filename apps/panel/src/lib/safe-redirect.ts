/**
 * Keeps post-auth navigation on this app. External and protocol-relative
 * targets fall back to the dashboard.
 */
export function safeRedirect(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) {
    return "/";
  }
  if (value.includes("://")) {
    return "/";
  }
  return value;
}
