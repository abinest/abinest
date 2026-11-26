import { type StableVersion, type UpdateStatus, stableVersionSchema } from "@abinest/contracts";
import { CACHE_MANAGER } from "@nestjs/cache-manager";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { type Cache } from "cache-manager";
import * as semver from "semver";

import { AppConfigService } from "../config/app-config.service";
import { type FetchFn } from "../plugins/plugins.types";
import { SystemSettingsService } from "../system-settings/system-settings.service";

import { githubReleaseSchema } from "./dto/github-release.schema";

export const SYSTEM_UPDATE_FETCH = Symbol("SYSTEM_UPDATE_FETCH");
export const SYSTEM_CORE_VERSION = Symbol("SYSTEM_CORE_VERSION");

// Fixed on purpose: forks that do not want upstream notices turn off updates.checkEnabled.
const LATEST_RELEASE_URL = "https://api.github.com/repos/abinest/abinest/releases/latest";
const GITHUB_API_VERSION = "2022-11-28";
const REQUEST_TIMEOUT_MS = 5_000;
const FRESH_TTL_MS = 24 * 60 * 60 * 1000;
// Keeps a GitHub outage from turning every admin page load into an outbound request.
const FAILURE_COOLDOWN_TTL_MS = 15 * 60 * 1000;

const FRESH_KEY = "system-update:fresh";
// Stored without TTL: it only serves while lookups fail, and every success replaces it.
const LAST_GOOD_KEY = "system-update:last-good";
const FAILED_KEY = "system-update:failed";

/** `checkedAt` is an ISO string so the snapshot survives a serializing cache store. */
interface ReleaseSnapshot {
  latest: StableVersion;
  releaseUrl: string;
  checkedAt: string;
}

/** Learns the latest stable abinest release on demand. State lives in the Nest cache. */
@Injectable()
export class UpdateCheckService {
  private readonly logger = new Logger(UpdateCheckService.name);
  // A pending promise cannot live in a cache store; it only lets concurrent callers share one request.
  private inflight?: Promise<void>;

  constructor(
    private readonly config: AppConfigService,
    private readonly settings: SystemSettingsService,
    @Inject(SYSTEM_UPDATE_FETCH) private readonly fetchFn: FetchFn,
    @Inject(SYSTEM_CORE_VERSION) private readonly current: string,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  async getStatus(): Promise<UpdateStatus> {
    if (!this.applies()) {
      return this.unknown();
    }
    const fresh = await this.cache.get<ReleaseSnapshot>(FRESH_KEY);
    if (fresh) {
      return this.toStatus(fresh);
    }
    if (!(await this.cache.get<boolean>(FAILED_KEY))) {
      this.inflight ??= this.refresh().finally(() => {
        this.inflight = undefined;
      });
      await this.inflight;
    }
    return this.toStatus(await this.cache.get<ReleaseSnapshot>(LAST_GOOD_KEY));
  }

  private applies(): boolean {
    return (
      this.settings.get("updates").checkEnabled &&
      this.config.nodeEnv !== "development" &&
      semver.valid(this.current) !== null &&
      semver.prerelease(this.current) === null
    );
  }

  private async refresh(): Promise<void> {
    try {
      const snapshot: ReleaseSnapshot = {
        ...(await this.fetchLatestRelease()),
        checkedAt: new Date().toISOString(),
      };
      await this.cache.set(FRESH_KEY, snapshot, FRESH_TTL_MS);
      await this.cache.set(LAST_GOOD_KEY, snapshot, 0);
      await this.cache.del(FAILED_KEY);
    } catch (error) {
      await this.cache.set(FAILED_KEY, true, FAILURE_COOLDOWN_TTL_MS);
      this.logger.warn(
        `update check failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async fetchLatestRelease(): Promise<Omit<ReleaseSnapshot, "checkedAt">> {
    const response = await this.fetchFn(new URL(LATEST_RELEASE_URL), {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": GITHUB_API_VERSION,
        "User-Agent": "abinest-api",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`latest release answered ${response.status}`);
    }
    const parsed = githubReleaseSchema.safeParse(await response.json());
    if (!parsed.success) {
      throw new Error("latest release body is not a GitHub release");
    }
    if (parsed.data.draft || parsed.data.prerelease) {
      throw new Error("latest release is a draft or prerelease");
    }
    const latest = stableVersionSchema.safeParse(parsed.data.tag_name.replace(/^v/, ""));
    if (!latest.success) {
      throw new Error(`latest release tag ${parsed.data.tag_name} is not a stable version`);
    }
    return { latest: latest.data, releaseUrl: parsed.data.html_url };
  }

  private toStatus(snapshot: ReleaseSnapshot | undefined): UpdateStatus {
    if (!snapshot) {
      return this.unknown();
    }
    return {
      status: semver.gt(snapshot.latest, this.current) ? "available" : "current",
      current: this.current,
      latest: snapshot.latest,
      releaseUrl: snapshot.releaseUrl,
      checkedAt: snapshot.checkedAt,
    };
  }

  private unknown(): UpdateStatus {
    return {
      status: "unknown",
      current: this.current,
      latest: null,
      releaseUrl: null,
      checkedAt: null,
    };
  }
}
