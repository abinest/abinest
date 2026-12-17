import { type PluginEngines } from "@abinest/contracts";
import {
  checkEngineRange,
  declaredEngineRange,
  type DeclaredEngineRange,
  type EngineRangeRejection,
} from "@abinest/contracts/plugin-engines";

import { type PluginHostVersions } from "./plugins.types";

export interface EngineRejection extends DeclaredEngineRange {
  rejection: EngineRangeRejection;
}

/** Shared by launch and the registry catalog, so a release listed as compatible always starts. */
export function engineRejection(
  engines: PluginEngines,
  versions: PluginHostVersions,
): EngineRejection | null {
  const declared = declaredEngineRange(engines);
  const rejection = checkEngineRange(declared.range, versions.abinest);
  return rejection ? { ...declared, rejection } : null;
}

export function describeEngineRejection({ field, range, rejection }: EngineRejection): string {
  return rejection.reason === "below-min-supported"
    ? `engines.${field} ${range} is below the minimum supported version ${rejection.minVersion}`
    : `engines.${field} ${range} needs abinest ${rejection.lowerBound} or newer, host is ${rejection.version}`;
}
