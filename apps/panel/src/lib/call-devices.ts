import { type CallDeviceKind } from "@/lib/call-media";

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
