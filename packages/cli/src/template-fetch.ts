import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import * as tar from "tar";

export const TEMPLATE_TARBALL_BASE = "https://codeload.github.com/abinest/plugin-template/tar.gz";

export type TemplateFetcher = (ref: string, destDir: string) => Promise<void>;

export const TOKEN_VARIABLES = [
  "GITHUB_TOKEN",
  "GH_TOKEN",
  "NODE_AUTH_TOKEN",
  "ABINEST_GITHUB_TOKEN",
] as const;

/** The first non-empty token variable, in the order of `TOKEN_VARIABLES`. */
export function tokenFromEnv(env: NodeJS.ProcessEnv): string | undefined {
  for (const name of TOKEN_VARIABLES) {
    const value = env[name]?.trim();
    if (value) {
      return value;
    }
  }
  return undefined;
}

export interface TemplateFetchOptions {
  baseUrl?: string;
  token?: string | undefined;
}

function refusedMessage(ref: string, status: number, sentToken: boolean): string {
  const base = `could not download template ref "${ref}" (HTTP ${String(status)})`;
  if (status !== 401 && status !== 403 && status !== 404) {
    return base;
  }
  return sentToken
    ? `${base}. A token was sent, so check that the ref exists and that the token can read the ` +
        "contents of abinest/plugin-template (a fine-grained token needs Contents: read, " +
        "a classic token needs repo; read:packages alone is not enough)."
    : `${base}. No token was sent. If the repository is private, set ` +
        `${TOKEN_VARIABLES.join(", ")} (first one set is used) to a token that can read its contents.`;
}

/** Downloads the template tarball at `ref` and extracts it into `destDir`, dropping the top folder. */
export async function fetchTemplateFromGitHub(
  ref: string,
  destDir: string,
  { baseUrl = TEMPLATE_TARBALL_BASE, token }: TemplateFetchOptions = {},
): Promise<void> {
  const url = `${baseUrl}/${encodeURIComponent(ref)}`;
  let response: Response;
  try {
    response = await fetch(url, token ? { headers: { Authorization: `Bearer ${token}` } } : {});
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`could not download template ref "${ref}": ${reason}`, { cause: error });
  }
  if (!response.ok || !response.body) {
    throw new Error(refusedMessage(ref, response.status, Boolean(token)));
  }
  // Both stream types describe the same web stream; the DOM and Node typings just disagree on the name.
  const body = Readable.fromWeb(response.body);
  await pipeline(body, tar.x({ cwd: destDir, strip: 1 }));
}
