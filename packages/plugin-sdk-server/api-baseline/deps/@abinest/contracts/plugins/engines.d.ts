import { type PluginEngines } from "./manifest.schema";
export type PluginEngineField = keyof PluginEngines;
export interface PluginEngineMismatch {
    field: PluginEngineField;
    range: string;
    version: string;
}
export type PluginEngineVersions = Partial<Record<PluginEngineField, string>>;
/**
 * `major.minor.patch` without prerelease or build tags. A snapshot such as `0.1.0-snapshot-x`
 * ranks below `0.1.0` in semver, so comparing it raw would reject plugins targeting the release it
 * will become.
 */
export declare function releaseVersion(version: string): string;
/** Workspace builds are never bumped; only the exact `0.0.0` counts, not a `0.0.0-*` prerelease. */
export declare function isUnversioned(version: string): boolean;
/** The manifest is strict, so every older host rejects one that carries listing fields. */
export declare const PLUGIN_LISTING_MIN_CORE = "0.2.0";
/** Compares by release part, like the launch check. */
export declare function allowsCoreBelow(range: string, version: string): boolean;
/** Checks only the fields a version is given for; each one is compared by its release part. */
export declare function checkPluginEngines(engines: PluginEngines, versions: PluginEngineVersions): PluginEngineMismatch[];
