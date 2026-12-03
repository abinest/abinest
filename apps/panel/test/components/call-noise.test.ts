import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AUTO_GATE_LEVEL } from "@/lib/call-devices";
import {
  createNoiseProcessor,
  dbToLevel,
  gateConfigOf,
  levelToDb,
  type NoiseProcessor,
} from "@/lib/call-noise";

const audio = vi.hoisted(() => {
  class FakeNode extends EventTarget {
    outputs = new Set<FakeNode>();
    connect(target: FakeNode): FakeNode {
      this.outputs.add(target);
      return target;
    }
    disconnect(): void {
      this.outputs.clear();
    }
  }

  class FakeRnnoise extends FakeNode {
    destroy = vi.fn();
    constructor(
      readonly context: unknown,
      readonly options: { maxChannels: number; wasmBinary: ArrayBuffer },
    ) {
      super();
      state.rnnoise.push(this);
    }
  }

  class FakeGate extends FakeNode {
    constructor(
      readonly context: unknown,
      readonly options: {
        openThreshold: number;
        closeThreshold: number;
        holdMs: number;
        maxChannels: number;
      },
    ) {
      super();
      state.gates.push(this);
    }
  }

  class FakeAnalyser extends FakeNode {
    fftSize = 2048;
    level = 0;
    getFloatTimeDomainData(target: Float32Array): void {
      target.fill(this.level);
    }
  }

  class FakeSource extends FakeNode {
    constructor(readonly track: unknown) {
      super();
    }
  }

  class FakeDestination extends FakeNode {
    readonly track = { stop: vi.fn() };
    stream = { getAudioTracks: () => [this.track] };
  }

  class FakeContext extends EventTarget {
    state: AudioContextState = "suspended";
    readonly options: unknown;
    audioWorklet = { addModule: vi.fn(async () => undefined) };
    sources: FakeSource[] = [];
    analyser = new FakeAnalyser();
    destination = new FakeDestination();
    resume = vi.fn(async () => {
      this.state = state.resumeTo;
    });
    close = vi.fn(async () => {
      this.state = "closed";
      this.dispatchEvent(new Event("statechange"));
    });
    constructor(options: unknown) {
      super();
      this.options = options;
      state.contexts.push(this);
    }
    createMediaStreamSource(stream: { getTracks(): unknown[] }): FakeSource {
      if (state.sourceError) {
        throw state.sourceError;
      }
      const source = new FakeSource(stream.getTracks()[0]);
      this.sources.push(source);
      return source;
    }
    createAnalyser(): FakeAnalyser {
      return this.analyser;
    }
    createMediaStreamDestination(): FakeDestination {
      return this.destination;
    }
  }

  const state = {
    contexts: [] as FakeContext[],
    rnnoise: [] as FakeRnnoise[],
    gates: [] as FakeGate[],
    resumeTo: "running" as AudioContextState,
    sourceError: undefined as Error | undefined,
    loadRnnoise: vi.fn(async () => new ArrayBuffer(8)),
  };

  return { FakeContext, FakeRnnoise, FakeGate, state };
});

vi.mock("@sapphi-red/web-noise-suppressor", () => ({
  loadRnnoise: audio.state.loadRnnoise,
  RnnoiseWorkletNode: audio.FakeRnnoise,
  NoiseGateWorkletNode: audio.FakeGate,
}));

class FakeMediaStream {
  constructor(private readonly tracks: unknown[]) {}
  getTracks(): unknown[] {
    return this.tracks;
  }
}

const micTrack = { id: "mic" } as unknown as MediaStreamTrack;

function options(track = micTrack) {
  return { kind: "audio", track, audioContext: {} } as Parameters<NoiseProcessor["init"]>[0];
}

function context() {
  return audio.state.contexts.at(-1)!;
}

function rnnoise() {
  return audio.state.rnnoise.at(-1)!;
}

function gate() {
  return audio.state.gates.at(-1)!;
}

async function started(on = false, level = AUTO_GATE_LEVEL, onFailure = vi.fn()) {
  const processor = await createNoiseProcessor({ on, level }, onFailure);
  await processor.init(options());
  return processor;
}

describe("noise gate scale", () => {
  it("maps the slider onto -80 to -20 dB", () => {
    expect(levelToDb(0)).toBe(-80);
    expect(levelToDb(100)).toBe(-20);
    expect(levelToDb(AUTO_GATE_LEVEL)).toBe(-50);
    expect(dbToLevel(-50)).toBe(50);
  });

  it("clamps values outside the scale", () => {
    expect(levelToDb(-10)).toBe(-80);
    expect(dbToLevel(-200)).toBe(0);
    expect(dbToLevel(0)).toBe(100);
  });

  it("uses the Auto level unless Manual has one", () => {
    const base = { noiseSuppression: true, noiseGate: true } as const;

    expect(gateConfigOf({ ...base, gateMode: "auto", gateLevel: 80 })).toEqual({
      on: true,
      level: AUTO_GATE_LEVEL,
    });
    expect(gateConfigOf({ ...base, gateMode: "manual", gateLevel: 80 }).level).toBe(80);
    expect(gateConfigOf({ ...base, gateMode: "manual" }).level).toBe(AUTO_GATE_LEVEL);
  });
});

describe("noise processor", () => {
  beforeEach(() => {
    audio.state.contexts.length = 0;
    audio.state.rnnoise.length = 0;
    audio.state.gates.length = 0;
    audio.state.resumeTo = "running";
    audio.state.sourceError = undefined;
    vi.stubGlobal("AudioContext", audio.FakeContext);
    vi.stubGlobal("MediaStream", FakeMediaStream);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("runs RNNoise in its own 48 kHz context on the microphone track", async () => {
    const processor = await started();

    expect(context().options).toMatchObject({ sampleRate: 48000 });
    expect(context().audioWorklet.addModule).toHaveBeenCalledTimes(2);
    expect(context().sources[0]!.track).toBe(micTrack);
    expect(context().sources[0]!.outputs.has(rnnoise())).toBe(true);
    expect(rnnoise().options.maxChannels).toBe(1);
    expect(processor.processedTrack).toBe(context().destination.track);
  });

  it("sends RNNoise straight out while the gate is off, and through the gate when on", async () => {
    const processor = await started(false);

    expect(rnnoise().outputs).toEqual(new Set([context().analyser, context().destination]));

    processor.configure({ on: true, level: AUTO_GATE_LEVEL });

    expect(rnnoise().outputs).toEqual(new Set([context().analyser, gate()]));
    expect(gate().outputs).toEqual(new Set([context().destination]));
  });

  it("builds the gate from the level with a lower close threshold", async () => {
    await started(true, 75);

    expect(gate().options).toEqual({
      openThreshold: -35,
      closeThreshold: -41,
      holdMs: 250,
      maxChannels: 1,
    });
  });

  it("rebuilds the gate only when the level changes", async () => {
    const processor = await started(true, AUTO_GATE_LEVEL);
    const first = gate();

    processor.configure({ on: false, level: AUTO_GATE_LEVEL });
    expect(gate()).toBe(first);

    processor.configure({ on: true, level: 20 });
    expect(gate()).not.toBe(first);
    expect(gate().options.openThreshold).toBe(-68);
    expect(first.outputs.size).toBe(0);
    expect(rnnoise().outputs.has(gate())).toBe(true);
  });

  it("follows a new microphone track and keeps the processed track", async () => {
    const processor = await started(true);
    const processed = processor.processedTrack;
    const previousSource = context().sources[0]!;
    const previousGate = gate();
    const next = { id: "headset" } as unknown as MediaStreamTrack;

    await processor.restart(options(next));

    expect(previousSource.outputs.size).toBe(0);
    expect(context().sources[1]!.track).toBe(next);
    expect(context().sources[1]!.outputs.has(rnnoise())).toBe(true);
    expect(gate()).not.toBe(previousGate);
    expect(gate().outputs.has(context().destination)).toBe(true);
    expect(processor.processedTrack).toBe(processed);
  });

  it("reports a restart it cannot follow instead of throwing", async () => {
    const onFailure = vi.fn();
    const processor = await started(false, AUTO_GATE_LEVEL, onFailure);
    audio.state.sourceError = new DOMException("rate", "NotSupportedError");

    await expect(processor.restart(options())).resolves.toBeUndefined();

    expect(onFailure).toHaveBeenCalledTimes(1);
  });

  it("reports a worklet error or a closed context once", async () => {
    const onFailure = vi.fn();
    await started(false, AUTO_GATE_LEVEL, onFailure);

    rnnoise().dispatchEvent(new Event("processorerror"));
    context().state = "closed";
    context().dispatchEvent(new Event("statechange"));

    expect(onFailure).toHaveBeenCalledTimes(1);
  });

  it("reads the level after RNNoise on the gate's scale", async () => {
    const processor = await started();

    context().analyser.level = 0;
    expect(processor.readLevel()).toBe(0);

    context().analyser.level = 10 ** (-50 / 20);
    expect(processor.readLevel()).toBeCloseTo(50);
  });

  it.each([
    [
      "the context does not start",
      () => {
        audio.state.resumeTo = "suspended";
      },
    ],
    [
      "the microphone cannot be connected",
      () => {
        audio.state.sourceError = new DOMException("rate", "NotSupportedError");
      },
    ],
  ])("fails to start and closes its context when %s", async (_case, arrange) => {
    arrange();
    const processor = await createNoiseProcessor({ on: false, level: AUTO_GATE_LEVEL }, vi.fn());

    await expect(processor.init(options())).rejects.toThrow();

    expect(context().close).toHaveBeenCalledTimes(1);
  });

  it("tears down once, however often it is destroyed", async () => {
    const onFailure = vi.fn();
    const processor = await started(true, AUTO_GATE_LEVEL, onFailure);

    await processor.destroy();
    await processor.destroy();

    expect(context().close).toHaveBeenCalledTimes(1);
    expect(rnnoise().destroy).toHaveBeenCalledTimes(1);
    expect(context().destination.track.stop).toHaveBeenCalledTimes(1);
    expect(context().sources[0]!.outputs.size).toBe(0);
    expect(onFailure).not.toHaveBeenCalled();
  });

  it("does nothing after it was destroyed", async () => {
    const processor = await started(false);
    await processor.destroy();

    processor.configure({ on: true, level: 10 });
    await processor.restart(options());

    expect(audio.state.gates).toHaveLength(1);
    expect(context().sources).toHaveLength(1);
  });

  it("fetches the model once, and again after a failed fetch", async () => {
    vi.resetModules();
    const fresh = await import("@/lib/call-noise");
    const gateOff = { on: false, level: AUTO_GATE_LEVEL };
    audio.state.loadRnnoise.mockClear();
    audio.state.loadRnnoise.mockRejectedValueOnce(new Error("offline"));

    await expect(fresh.createNoiseProcessor(gateOff, vi.fn())).rejects.toThrow("offline");
    await fresh.createNoiseProcessor(gateOff, vi.fn());
    await fresh.createNoiseProcessor(gateOff, vi.fn());

    expect(audio.state.loadRnnoise).toHaveBeenCalledTimes(2);
  });
});
