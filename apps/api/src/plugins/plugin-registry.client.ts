import { ErrorCode } from "@abinest/contracts";
import { CACHE_MANAGER } from "@nestjs/cache-manager";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { OnEvent } from "@nestjs/event-emitter";
import { type Cache } from "cache-manager";

import { AppException } from "../common/errors/app.exception";
import { SystemSettingsService } from "../system-settings/system-settings.service";
import {
  SYSTEM_SETTINGS_CHANGED_EVENT,
  type SystemSettingsChangedEvent,
} from "../system-settings/system-settings.types";

import { registryIndexSchema, type RegistryIndex } from "./dto/registry-index.schema";
import { type FetchFn, type GetIndexOptions } from "./plugins.types";

export const PLUGIN_REGISTRY_FETCH = Symbol("PLUGIN_REGISTRY_FETCH");

const GITHUB_API_ORIGIN = "https://api.github.com";
const GITHUB_API_VERSION = "2022-11-28";
const MAX_REDIRECTS = 3;

/**
 * Reads the registry index and downloads release assets from GitHub. The only place that knows
 * the token, so the rule "the token never leaves api.github.com" is enforced in one spot.
 */
@Injectable()
export class PluginRegistryClient {
  private readonly logger = new Logger(PluginRegistryClient.name);
  private inflight?: Promise<RegistryIndex>;

  constructor(
    private readonly settings: SystemSettingsService,
    @Inject(PLUGIN_REGISTRY_FETCH) private readonly fetchFn: FetchFn,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  /** Throws `PLUGIN_REGISTRY_UNAVAILABLE` only when no index was ever read successfully. */
  async getIndex(options: GetIndexOptions = {}): Promise<RegistryIndex> {
    if (!options.fresh && this.ttlMs() > 0) {
      const cached = await this.cache.get<RegistryIndex>(this.cacheKey("index"));
      if (cached) {
        return cached;
      }
    }
    // One GitHub request serves every caller that arrives while it is in flight.
    this.inflight ??= this.refresh().finally(() => {
      this.inflight = undefined;
    });
    return this.inflight;
  }

  /**
   * The repository is part of the cache key, so a repo change already misses the cache; a token
   * change does not, so the current repo's index is dropped on any plugins settings write.
   */
  @OnEvent(SYSTEM_SETTINGS_CHANGED_EVENT)
  async onSettingsChanged(event: SystemSettingsChangedEvent): Promise<void> {
    if (event.group === "plugins") {
      await this.cache.del(this.cacheKey("index"));
    }
  }

  /** Downloads a release asset into memory, aborting past `maxBytes`. */
  download(url: string, maxBytes: number): Promise<Buffer> {
    return this.fetchLimited(
      url,
      "application/octet-stream",
      maxBytes,
      "The plugin release could not be downloaded.",
    );
  }

  /** Reads one file of the registry repository's default branch, aborting past `maxBytes`. */
  readFile(path: string, maxBytes: number): Promise<Buffer> {
    const encoded = path.split("/").map(encodeURIComponent).join("/");
    const url = new URL(
      `/repos/${this.settings.get("plugins").registryRepo}/contents/${encoded}`,
      GITHUB_API_ORIGIN,
    );
    return this.fetchLimited(
      url,
      "application/vnd.github.raw+json",
      maxBytes,
      "The plugin listing file could not be downloaded.",
    );
  }

  private async fetchLimited(
    url: string | URL,
    accept: string,
    maxBytes: number,
    detail: string,
  ): Promise<Buffer> {
    try {
      let target = new URL(url);
      if (target.origin !== GITHUB_API_ORIGIN) {
        throw new Error(`asset URL is not on ${GITHUB_API_ORIGIN}`);
      }

      // Redirects are followed by hand so credentials provably stay on api.github.com: GitHub
      // answers asset requests with a redirect to a signed URL on another host.
      for (let hop = 0; ; hop++) {
        const response = await this.fetchFn(target, {
          headers: this.headers(accept, target),
          redirect: "manual",
        });
        if (!isRedirect(response.status)) {
          if (!response.ok) {
            throw new Error(`asset answered ${response.status}`);
          }
          return await readLimited(response, maxBytes);
        }
        await response.body?.cancel();
        const location = response.headers.get("location");
        if (!location || hop >= MAX_REDIRECTS) {
          throw new Error(`asset redirect ${location ? "limit reached" : "without location"}`);
        }
        target = new URL(location, target);
        if (target.protocol !== "https:") {
          throw new Error("asset redirect is not https");
        }
      }
    } catch (error) {
      this.logger.warn(`plugin asset download failed: ${errorMessage(error)}`);
      throw new AppException(ErrorCode.PLUGIN_DOWNLOAD_FAILED, { detail, cause: error });
    }
  }

  private async refresh(): Promise<RegistryIndex> {
    let index: RegistryIndex;
    try {
      index = await this.fetchIndex();
    } catch (error) {
      this.logger.warn(`plugin registry index refresh failed: ${errorMessage(error)}`);
      const lastGood = await this.cache.get<RegistryIndex>(this.cacheKey("last-good"));
      if (lastGood) {
        return lastGood;
      }
      throw new AppException(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE, {
        detail: "The plugin registry is unavailable.",
        cause: error,
      });
    }

    const ttlMs = this.ttlMs();
    if (ttlMs > 0) {
      await this.cache.set(this.cacheKey("index"), index, ttlMs);
    }
    // Never expires (TTL 0): it only serves when GitHub fails, and it is replaced on every success.
    await this.cache.set(this.cacheKey("last-good"), index, 0);
    return index;
  }

  private ttlMs(): number {
    return this.settings.get("plugins").registryCacheTtlSeconds * 1000;
  }

  private cacheKey(kind: "index" | "last-good"): string {
    return `plugin-registry:${this.settings.get("plugins").registryRepo}:${kind}`;
  }

  private async fetchIndex(): Promise<RegistryIndex> {
    const url = new URL(
      `/repos/${this.settings.get("plugins").registryRepo}/contents/index.json`,
      GITHUB_API_ORIGIN,
    );
    const response = await this.fetchFn(url, {
      headers: this.headers("application/vnd.github.raw+json", url),
    });
    if (!response.ok) {
      throw new Error(`index.json answered ${response.status}`);
    }
    const parsed = registryIndexSchema.safeParse(await response.json());
    if (!parsed.success) {
      throw new Error("index.json is not a valid registry index");
    }
    return parsed.data;
  }

  private headers(accept: string, target: URL): Record<string, string> {
    const headers: Record<string, string> = { Accept: accept, "User-Agent": "abinest-api" };
    if (target.origin !== GITHUB_API_ORIGIN) {
      return headers;
    }
    headers["X-GitHub-Api-Version"] = GITHUB_API_VERSION;
    const { registryToken } = this.settings.get("plugins");
    if (registryToken) {
      headers.Authorization = `Bearer ${registryToken}`;
    }
    return headers;
  }
}

function isRedirect(status: number): boolean {
  return status >= 300 && status < 400;
}

async function readLimited(response: Response, maxBytes: number): Promise<Buffer> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    await response.body?.cancel();
    throw new Error(`asset is larger than ${maxBytes} bytes`);
  }
  if (!response.body) {
    return Buffer.alloc(0);
  }

  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      return Buffer.concat(chunks);
    }
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error(`asset is larger than ${maxBytes} bytes`);
    }
    chunks.push(value);
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
