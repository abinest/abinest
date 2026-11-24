import { PluginApiError, type PluginApi, type PluginApiQuery } from "@abinest/plugin-sdk-panel";

export interface PluginHttpRequest {
  method: "get" | "post" | "put" | "patch" | "delete";
  url: string;
  params?: PluginApiQuery;
  data?: unknown;
}

/** The subset of the shared axios instance the scoped client needs. */
export interface PluginHttpClient {
  request<T>(config: PluginHttpRequest): Promise<{ data: T }>;
}

export interface NormalizedPluginError {
  code: string;
  status?: number;
  /** The parsed problem body; `pluginCode` is the machine code a plugin's own handler rejected with. */
  problem?: { pluginCode?: string };
}

function assertPluginPath(path: string): void {
  let decoded = path;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    // malformed escapes are caught by the checks on the raw path
  }
  if (!path.startsWith("/") || path.includes("..") || decoded.includes("..")) {
    throw new PluginApiError(`invalid plugin api path: ${path}`, 0, "invalid_path");
  }
}

/**
 * Client rooted at `/ext/<pluginId>` on the shared axios instance, so cookies and the CSRF header
 * behave exactly as for host calls. The path is validated before any request is made.
 */
export function createPluginApi(
  pluginId: string,
  client: PluginHttpClient,
  normalize: (error: unknown) => NormalizedPluginError,
): PluginApi {
  async function call<T>(request: Omit<PluginHttpRequest, "url">, path: string): Promise<T> {
    assertPluginPath(path);
    try {
      const { data } = await client.request<T>({ ...request, url: `/ext/${pluginId}${path}` });
      return data;
    } catch (error) {
      const normalized = normalize(error);
      throw new PluginApiError(
        `plugin ${pluginId} request failed (${normalized.code})`,
        normalized.status ?? 0,
        normalized.code,
        normalized.problem?.pluginCode,
      );
    }
  }

  return {
    get: (path, query) => call({ method: "get", params: query }, path),
    post: (path, body) => call({ method: "post", data: body }, path),
    put: (path, body) => call({ method: "put", data: body }, path),
    patch: (path, body) => call({ method: "patch", data: body }, path),
    delete: (path) => call({ method: "delete" }, path),
  };
}
