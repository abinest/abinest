import { type PluginListingText, type PluginManifest } from "@abinest/contracts";

import { type RegistryRelease } from "./dto/registry-index.schema";

/** `abinest` is the `@abinest/api` version: every `@abinest/*` package is released in lockstep. */
export interface PluginHostVersions {
  abinest: string;
}

/** Executes a DDL statement. Bound to Prisma in `PluginHostModule`; the host itself stays Prisma-free. */
export type PluginDdl = (statement: string) => Promise<unknown>;

export interface LaunchOptions {
  /** Defaults to true for plugins with `storage`. Reload passes false to skip plugin migrations. */
  migrate?: boolean;
  /**
   * Runs after the engines check and before any other side effect; `false` aborts the launch.
   * Persona setup goes here so an incompatible plugin never creates or renames its user.
   */
  beforeStart?: () => Promise<boolean>;
}

export interface DiscoveredPlugin {
  pluginId: string;
  root: string;
  manifest: PluginManifest;
}

export interface InstallableRelease {
  version: string;
  source: RegistryRelease;
}

export interface CatalogRelease {
  version: string;
  prerelease: boolean;
  publishedAt: string;
  /** False also for a manifest this host cannot parse or that disagrees with the index. */
  compatible: boolean;
  /** Set only when the manifest is valid for this host and matches the index. */
  manifest: PluginManifest | null;
  source: RegistryRelease;
}

/** Paths in the registry repository, already checked to lie inside the plugin's listing folder. */
export interface ListingFiles {
  version: string;
  icon: string | null;
  screenshots: string[];
  changelog: string | null;
}

export interface CatalogEntry {
  pluginId: string;
  repository: string;
  latestVersion: string | null;
  releases: CatalogRelease[];
  /** From the newest non-prerelease release, compatible or not. */
  listing: PluginListingText;
  listingFiles: ListingFiles | null;
}

export type Catalog = Map<string, CatalogEntry>;

export type ReleaseSelection =
  | { kind: "selected"; release: CatalogRelease & { manifest: PluginManifest } }
  | { kind: "not-found" };

export type FetchFn = typeof fetch;

export interface GetIndexOptions {
  /** Skips the TTL but still falls back to the last good index when GitHub fails. */
  fresh?: boolean;
}
