import { type PluginEngines } from "@abinest/contracts";
import {
  checkEngineRange,
  type EngineRangeRejection,
  type PluginEngineField,
} from "@abinest/contracts/plugin-engines";

import { type PluginHostVersions } from "./plugins.types";

export interface EngineRejection {
  field: PluginEngineField;
  range: string;
  rejection: EngineRangeRejection;
}

/** Shared by launch and the registry catalog, so a release listed as compatible always starts. */
export function engineRejections(
  engines: PluginEngines,
  versions: PluginHostVersions,
): EngineRejection[] {
  const rejections: EngineRejection[] = [];
  for (const field of ["core", "sdk"] as const) {
    const range = engines[field];
    const rejection = checkEngineRange(range, versions[field]);
    if (rejection) {
      rejections.push({ field, range, rejection });
    }
  }
  return rejections;
}

export function describeEngineRejection({ field, range, rejection }: EngineRejection): string {
  return rejection.reason === "below-min-supported"
    ? `engines.${field} ${range} is below the minimum supported version ${rejection.minVersion}`
    : `engines.${field} ${range} needs ${field} ${rejection.lowerBound} or newer, host ${field} is ${rejection.version}`;
}
