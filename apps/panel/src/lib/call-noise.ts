import {
  loadRnnoise,
  NoiseGateWorkletNode,
  RnnoiseWorkletNode,
} from "@sapphi-red/web-noise-suppressor";
import gateWorkletUrl from "@sapphi-red/web-noise-suppressor/noiseGateWorklet.js?url&no-inline";
import rnnoiseWasmUrl from "@sapphi-red/web-noise-suppressor/rnnoise.wasm?url";
import rnnoiseSimdWasmUrl from "@sapphi-red/web-noise-suppressor/rnnoise_simd.wasm?url";
import rnnoiseWorkletUrl from "@sapphi-red/web-noise-suppressor/rnnoiseWorklet.js?url";

// Not inline: verbatimModuleSyntax would keep a bare import and load livekit-client eagerly.
import type { AudioProcessorOptions, Track, TrackProcessor } from "livekit-client";

import { type CallAudioSettings, gateLevelOf } from "@/lib/call-devices";

const SILENCE_DB = -80;
const LOUDEST_DB = -20;
const CLOSE_BELOW_DB = 6;
const GATE_HOLD_MS = 250;
// RNNoise's model is trained on 48 kHz frames.
const SAMPLE_RATE = 48000;
const RESUME_TIMEOUT_MS = 2000;

export interface NoiseGateConfig {
  on: boolean;
  /** 0 to 100, the same scale as the level bar. */
  level: number;
}

export interface NoiseProcessor extends TrackProcessor<Track.Kind.Audio, AudioProcessorOptions> {
  configure(gate: NoiseGateConfig): void;
  /** 0 to 100, the same scale as the gate level. */
  readLevel(): number;
}

function clampLevel(level: number): number {
  return Math.min(100, Math.max(0, level));
}

export function levelToDb(level: number): number {
  return SILENCE_DB + ((LOUDEST_DB - SILENCE_DB) * clampLevel(level)) / 100;
}

export function dbToLevel(db: number): number {
  return clampLevel(((db - SILENCE_DB) * 100) / (LOUDEST_DB - SILENCE_DB));
}

export function gateConfigOf(settings: CallAudioSettings): NoiseGateConfig {
  return {
    on: settings.noiseGate,
    level: gateLevelOf(settings),
  };
}

let wasmBinary: Promise<ArrayBuffer> | undefined;

/** Fetches the model once per page; a failed fetch is retried by the next call. */
export function loadNoiseAssets(): Promise<ArrayBuffer> {
  wasmBinary ??= loadRnnoise({ url: rnnoiseWasmUrl, simdUrl: rnnoiseSimdWasmUrl }).catch(
    (error: unknown) => {
      wasmBinary = undefined;
      throw error;
    },
  );
  return wasmBinary;
}

async function resumeWithin(context: AudioContext, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    context.resume(),
    new Promise<void>((resolve) => {
      timer = setTimeout(resolve, ms);
    }),
  ]);
  clearTimeout(timer);
  if (context.state !== "running") {
    throw new Error(`Audio context is ${context.state}`);
  }
}

class RnnoiseProcessor implements NoiseProcessor {
  readonly name = "abinest-noise-suppression";
  processedTrack?: MediaStreamTrack;

  private context?: AudioContext;
  private source?: MediaStreamAudioSourceNode;
  private rnnoise?: RnnoiseWorkletNode;
  private gateNode?: NoiseGateWorkletNode;
  private analyser?: AnalyserNode;
  private destination?: MediaStreamAudioDestinationNode;
  private samples?: Float32Array<ArrayBuffer>;
  private destroyed = false;
  private failed = false;

  constructor(
    private gate: NoiseGateConfig,
    private readonly wasm: ArrayBuffer,
    private readonly onFailure: () => void,
  ) {}

  // LiveKit hands over the room's context, which runs at the device rate, so it is not used.
  async init({ track }: AudioProcessorOptions): Promise<void> {
    try {
      const context = new AudioContext({ sampleRate: SAMPLE_RATE, latencyHint: "interactive" });
      this.context = context;
      await Promise.all([
        context.audioWorklet.addModule(rnnoiseWorkletUrl),
        context.audioWorklet.addModule(gateWorkletUrl),
      ]);
      await resumeWithin(context, RESUME_TIMEOUT_MS);
      if (this.destroyed) {
        throw new Error("Noise processor was destroyed while starting");
      }
      this.rnnoise = new RnnoiseWorkletNode(context, { maxChannels: 1, wasmBinary: this.wasm });
      this.rnnoise.addEventListener("processorerror", this.fail);
      this.analyser = context.createAnalyser();
      this.analyser.fftSize = 1024;
      this.samples = new Float32Array(this.analyser.fftSize);
      this.destination = context.createMediaStreamDestination();
      this.processedTrack = this.destination.stream.getAudioTracks()[0];
      this.connectSource(track);
      this.buildGate();
      this.wire();
      context.addEventListener("statechange", () => {
        if (context.state === "closed") {
          this.fail();
        }
      });
    } catch (error) {
      await this.destroy();
      throw error;
    }
  }

  // A failure here is reported instead of thrown: throwing would fail LiveKit's device switch.
  async restart({ track }: AudioProcessorOptions): Promise<void> {
    if (this.destroyed || !this.rnnoise) {
      return;
    }
    try {
      this.connectSource(track);
      // A gate whose input was empty during the swap may have stopped processing for good.
      this.buildGate();
      this.wire();
    } catch {
      this.fail();
    }
  }

  configure(gate: NoiseGateConfig): void {
    const levelChanged = gate.level !== this.gate.level;
    this.gate = gate;
    if (this.destroyed || !this.rnnoise) {
      return;
    }
    if (levelChanged) {
      this.buildGate();
    }
    this.wire();
  }

  readLevel(): number {
    if (!this.analyser || !this.samples) {
      return 0;
    }
    this.analyser.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (const sample of this.samples) {
      sum += sample * sample;
    }
    const rms = Math.sqrt(sum / this.samples.length);
    return rms > 0 ? dbToLevel(20 * Math.log10(rms)) : 0;
  }

  async destroy(): Promise<void> {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.source?.disconnect();
    this.rnnoise?.removeEventListener("processorerror", this.fail);
    this.rnnoise?.disconnect();
    this.rnnoise?.destroy();
    this.gateNode?.disconnect();
    this.analyser?.disconnect();
    this.processedTrack?.stop();
    if (this.context && this.context.state !== "closed") {
      await this.context.close().catch(() => undefined);
    }
  }

  private readonly fail = (): void => {
    if (this.destroyed || this.failed) {
      return;
    }
    this.failed = true;
    this.onFailure();
  };

  private connectSource(track: MediaStreamTrack): void {
    this.source?.disconnect();
    // Firefox throws here when the microphone's rate differs from the context's.
    this.source = this.context!.createMediaStreamSource(new MediaStream([track]));
    this.source.connect(this.rnnoise!);
  }

  private buildGate(): void {
    this.gateNode?.disconnect();
    const openThreshold = levelToDb(this.gate.level);
    this.gateNode = new NoiseGateWorkletNode(this.context!, {
      openThreshold,
      closeThreshold: openThreshold - CLOSE_BELOW_DB,
      holdMs: GATE_HOLD_MS,
      maxChannels: 1,
    });
  }

  private wire(): void {
    const rnnoise = this.rnnoise!;
    const gate = this.gateNode!;
    const destination = this.destination!;
    rnnoise.disconnect();
    gate.disconnect();
    rnnoise.connect(this.analyser!);
    if (this.gate.on) {
      rnnoise.connect(gate);
      gate.connect(destination);
    } else {
      rnnoise.connect(destination);
    }
  }
}

/** `onFailure` runs once when the processing stops working after it started. */
export async function createNoiseProcessor(
  gate: NoiseGateConfig,
  onFailure: () => void,
): Promise<NoiseProcessor> {
  return new RnnoiseProcessor(gate, await loadNoiseAssets(), onFailure);
}
