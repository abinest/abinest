import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearCallDevice, readCallDevice, writeCallDevice } from "@/lib/call-devices";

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
