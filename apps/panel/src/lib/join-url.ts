import { registerSchema } from "@abinest/contracts";
import { type Router } from "vue-router";

export function joinUrl(
  router: Pick<Router, "resolve">,
  token: string,
  origin: string = globalThis.location.origin,
): string {
  const path = router.resolve({ name: "project-join", params: { token } }).href;
  return new URL(path, origin).href;
}

export function joinTokenFromRedirect(redirect: unknown): string | null {
  const segment =
    typeof redirect === "string"
      ? /^\/join\/([^/?#]+)\/?(?:[?#]|$)/.exec(redirect)?.[1]
      : undefined;
  if (!segment) {
    return null;
  }
  try {
    const parsed = registerSchema.shape.joinToken.safeParse(decodeURIComponent(segment));
    return parsed.data ?? null;
  } catch {
    return null;
  }
}
