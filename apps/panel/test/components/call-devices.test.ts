import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  clearCallDevice,
  readCallAudioSettings,
  readCallDevice,
  writeCallAudioSettings,
  writeCallDevice,
} from "@/lib/call-devices";

describe("stored call devices", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads nothing before a choice", () => {
    expect(readCallDevice("audioinput")).toBeUndefined();
  });

  it("keeps the microphone and the speaker apart", () => {
    writeCallDevice("audioinput", "headset");
    writeCallDevice("audiooutput", "speakers");

    expect(readCallDevice("audioinput")).toBe("headset");
    expect(readCallDevice("audiooutput")).toBe("speakers");
  });

  it("forgets only the cleared kind", () => {
    writeCallDevice("audioinput", "headset");
    writeCallDevice("audiooutput", "speakers");

    clearCallDevice("audioinput");

    expect(readCallDevice("audioinput")).toBeUndefined();
    expect(readCallDevice("audiooutput")).toBe("speakers");
  });

  it("works without storage", () => {
    const fail = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    vi.stubGlobal("localStorage", { getItem: fail, setItem: fail, removeItem: fail });

    expect(readCallDevice("audioinput")).toBeUndefined();
    expect(() => writeCallDevice("audioinput", "headset")).not.toThrow();
    expect(() => clearCallDevice("audioinput")).not.toThrow();
  });
});

describe("stored call audio settings", () => {
  const KEY = "abinest.call.audioProcessing";

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("starts with suppression on, the gate off and Auto sensitivity", () => {
    expect(readCallAudioSettings()).toEqual({
      noiseSuppression: true,
      noiseGate: false,
      gateMode: "auto",
    });
  });

  it("reads back what was written", () => {
    const settings = {
      noiseSuppression: false,
      noiseGate: true,
      gateMode: "manual",
      gateLevel: 72,
    } as const;

    writeCallAudioSettings(settings);

    expect(readCallAudioSettings()).toEqual(settings);
  });

  it("keeps a manual level while Auto is chosen", () => {
    writeCallAudioSettings({
      noiseSuppression: true,
      noiseGate: true,
      gateMode: "auto",
      gateLevel: 30,
    });

    expect(readCallAudioSettings().gateLevel).toBe(30);
  });

  it.each(["not json", "42", "null", "[]"])("uses the defaults for %s", (stored) => {
    localStorage.setItem(KEY, stored);

    expect(readCallAudioSettings()).toEqual({
      noiseSuppression: true,
      noiseGate: false,
      gateMode: "auto",
    });
  });

  it("replaces only the fields that are not valid", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        noiseSuppression: false,
        noiseGate: "yes",
        gateMode: "loud",
        gateLevel: 140,
      }),
    );

    expect(readCallAudioSettings()).toEqual({
      noiseSuppression: false,
      noiseGate: false,
      gateMode: "auto",
      gateLevel: undefined,
    });
  });

  it("works without storage", () => {
    const fail = () => {
      throw new DOMException("blocked", "SecurityError");
    };
    vi.stubGlobal("localStorage", { getItem: fail, setItem: fail, removeItem: fail });

    expect(readCallAudioSettings().noiseSuppression).toBe(true);
    expect(() =>
      writeCallAudioSettings({ noiseSuppression: true, noiseGate: false, gateMode: "auto" }),
    ).not.toThrow();
  });
});
