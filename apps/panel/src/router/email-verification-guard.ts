import { type RouteLocationRaw } from "vue-router";

/** Where an authenticated user must go for their email state, or `null` to let the route load. */
export function emailVerificationRedirect(
  pending: boolean,
  to: { name?: unknown; fullPath: string },
): RouteLocationRaw | null {
  const onVerifyScreen = to.name === "verify-email";
  if (pending && !onVerifyScreen) {
    return { name: "verify-email", query: { redirect: to.fullPath } };
  }
  if (!pending && onVerifyScreen) {
    return { name: "dashboard" };
  }
  return null;
}
