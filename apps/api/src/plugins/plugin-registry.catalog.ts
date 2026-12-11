import {
  ErrorCode,
  PLUGIN_VERSION_PATTERN,
  pluginManifestSchema,
  readPluginListing,
  type PluginManifest,
  type PluginRegistryEntry,
} from "@abinest/contracts";
import { checkPluginEngines, isUnversioned } from "@abinest/contracts/plugin-engines";

import { AppException } from "../common/errors/app.exception";

import { type RegistryIndex, type RegistryRelease } from "./dto/registry-index.schema";
import {
  type Catalog,
  type CatalogEntry,
  type CatalogRelease,
  type PluginHostVersions,
  type ReleaseSelection,
} from "./plugins.types";

/** Turns the raw index into per-plugin entries judged against this host's versions. */
export function buildCatalog(index: RegistryIndex, versions: PluginHostVersions): Catalog {
  const catalog: Catalog = new Map();
  for (const [pluginId, plugin] of Object.entries(index.plugins)) {
    const releases = plugin.releases
      .map((release) => toCatalogRelease(pluginId, release, versions))
      .sort((a, b) => compareVersionsDesc(a.version, b.version));
    const latest = releases.find((release) => release.compatible && !release.prerelease);
    const newestStable = releases.find((release) => !release.prerelease);
    catalog.set(pluginId, {
      pluginId,
      repository: plugin.repository,
      latestVersion: latest?.version ?? null,
      releases,
      listing: readPluginListing(newestStable?.source.manifest),
    });
  }
  return catalog;
}

export function toRegistryEntry(entry: CatalogEntry): PluginRegistryEntry {
  return {
    repository: entry.repository,
    latestVersion: entry.latestVersion,
    releases: entry.releases.map(({ version, prerelease, publishedAt, compatible }) => ({
      version,
      prerelease,
      publishedAt,
      compatible,
    })),
  };
}

/**
 * Without `version` picks `latestVersion`; an explicit version may be a prerelease. Not-found is
 * returned rather than thrown so the caller can retry once against a fresh index.
 */
export function selectRelease(
  entry: CatalogEntry | undefined,
  version: string | undefined,
): ReleaseSelection {
  if (!entry) {
    return { kind: "not-found" };
  }

  const wanted = version ?? entry.latestVersion;
  if (wanted === null) {
    throw new AppException(ErrorCode.PLUGIN_INCOMPATIBLE, {
      detail: "No release of this plugin is compatible with this host.",
    });
  }

  const release = entry.releases.find((candidate) => candidate.version === wanted);
  if (!release) {
    return { kind: "not-found" };
  }
  if (!release.compatible || !release.manifest) {
    throw new AppException(ErrorCode.PLUGIN_INCOMPATIBLE, {
      detail: "This release is not compatible with this host.",
    });
  }
  return { kind: "selected", release: { ...release, manifest: release.manifest } };
}

function toCatalogRelease(
  pluginId: string,
  release: RegistryRelease,
  versions: PluginHostVersions,
): CatalogRelease {
  const parsed = pluginManifestSchema.safeParse(release.manifest);
  const manifest =
    parsed.success && parsed.data.id === pluginId && parsed.data.version === release.version
      ? parsed.data
      : null;
  return {
    version: release.version,
    prerelease: release.prerelease,
    publishedAt: release.publishedAt,
    compatible: manifest !== null && enginesSatisfied(manifest, versions),
    manifest,
    source: release,
  };
}

/** Same rule as the launch check, so a listed compatible release is always launchable. */
function enginesSatisfied(manifest: PluginManifest, versions: PluginHostVersions): boolean {
  if (isUnversioned(versions.core)) {
    return true;
  }
  return checkPluginEngines(manifest.engines, versions).length === 0;
}

/** Numeric `major.minor.patch` compare: negative when `a` is older than `b`. Unparsable sorts oldest. */
export function compareVersions(a: string, b: string): number {
  return compareVersionsDesc(b, a);
}

function compareVersionsDesc(a: string, b: string): number {
  const left = versionParts(a);
  const right = versionParts(b);
  if (!left || !right) {
    return left ? -1 : right ? 1 : 0;
  }
  for (let i = 0; i < 3; i++) {
    const diff = (right[i] ?? 0) - (left[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

function versionParts(version: string): number[] | null {
  return PLUGIN_VERSION_PATTERN.test(version) ? version.split(".").map(Number) : null;
}
