import { z } from "zod";

import { type CallDeviceKind } from "@/lib/call-media";

const AUDIO_SETTINGS_KEY = "abinest.call.audioProcessing";

// Each field falls back on its own, so one bad value does not reset the other choices.
const callAudioSettingsSchema = z.object({
  noiseSuppression: z.boolean().catch(true),
  noiseGate: z.boolean().catch(false),
  gateMode: z.enum(["auto", "manual"]).catch("auto"),
  gateLevel: z.number().min(0).max(100).optional().catch(undefined),
});

export type CallAudioSettings = z.infer<typeof callAudioSettingsSchema>;

export const DEFAULT_CALL_AUDIO_SETTINGS: CallAudioSettings = Object.freeze({
  noiseSuppression: true,
  noiseGate: false,
  gateMode: "auto",
});

/** On the 0 to 100 gate scale. */
export const AUTO_GATE_LEVEL = 50;

export function gateLevelOf(settings: CallAudioSettings): number {
  return settings.gateMode === "manual" ? (settings.gateLevel ?? AUTO_GATE_LEVEL) : AUTO_GATE_LEVEL;
}

function storageKey(kind: CallDeviceKind): string {
  return `abinest.call.${kind}`;
}

// Storage can throw (blocked site data, full quota); a call must work without it.
export function readCallDevice(kind: CallDeviceKind): string | undefined {
  try {
    return localStorage.getItem(storageKey(kind)) ?? undefined;
  } catch {
    return undefined;
  }
}

export function writeCallDevice(kind: CallDeviceKind, deviceId: string): void {
  try {
    localStorage.setItem(storageKey(kind), deviceId);
  } catch {
    return;
  }
}

export function clearCallDevice(kind: CallDeviceKind): void {
  try {
    localStorage.removeItem(storageKey(kind));
  } catch {
    return;
  }
}

export function readCallAudioSettings(): CallAudioSettings {
  try {
    const stored = localStorage.getItem(AUDIO_SETTINGS_KEY);
    if (stored === null) {
      return { ...DEFAULT_CALL_AUDIO_SETTINGS };
    }
    const parsed = callAudioSettingsSchema.safeParse(JSON.parse(stored));
    return parsed.success ? parsed.data : { ...DEFAULT_CALL_AUDIO_SETTINGS };
  } catch {
    return { ...DEFAULT_CALL_AUDIO_SETTINGS };
  }
}

export function writeCallAudioSettings(settings: CallAudioSettings): void {
  try {
    localStorage.setItem(AUDIO_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    return;
  }
}
