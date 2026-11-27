import { type Router } from "vue-router";

export function joinUrl(
  router: Pick<Router, "resolve">,
  token: string,
  origin: string = globalThis.location.origin,
): string {
  const path = router.resolve({ name: "project-join", params: { token } }).href;
  return new URL(path, origin).href;
}
