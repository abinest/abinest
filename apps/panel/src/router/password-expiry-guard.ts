import { type RouteLocationRaw } from "vue-router";

/** Where an authenticated user must go for their password state, or `null` to let the route load. */
export function passwordExpiryRedirect(
  passwordExpired: boolean,
  to: { name?: unknown; fullPath: string },
): RouteLocationRaw | null {
  const onExpiredScreen = to.name === "password-expired";
  if (passwordExpired && !onExpiredScreen) {
    return { name: "password-expired", query: { redirect: to.fullPath } };
  }
  if (!passwordExpired && onExpiredScreen) {
    return { name: "dashboard" };
  }
  return null;
}
