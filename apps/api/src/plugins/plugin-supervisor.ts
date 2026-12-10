import { extname, join } from "node:path";
import { Worker } from "node:worker_threads";

import { ErrorCode } from "@abinest/contracts";
import { type BirpcReturn } from "birpc";

import { AppException } from "../common/errors/app.exception";
import { type PluginWorkerConfig } from "../config/app-config.service";

import { type PluginChannelRegistry } from "./plugin-channel-registry";
import { type PluginCommandRegistry } from "./plugin-command-registry";
import { type PluginRoomTypeRegistry } from "./plugin-room-type-registry";
import { type PluginRouteRegistry } from "./plugin-route-registry";
import {
  pluginRegistrationsSchema,
  replyErrorHandler,
  type HostFns,
  type PluginRegistrations,
  type PluginWorkerData,
  type WorkerFns,
} from "./worker/plugin-worker.protocol";

export type SupervisorState = "spawning" | "starting" | "running" | "stopping" | "dead";

export interface PluginSupervisorOptions {
  data: PluginWorkerData;
  config: PluginWorkerConfig;
  routes: PluginRouteRegistry;
  commands: PluginCommandRegistry;
  roomTypes: PluginRoomTypeRegistry;
  channels: PluginChannelRegistry;
  hostFns: HostFns;
  /** Called once when the worker is gone. `expected` is true for host-initiated stops. */
  onExit?: (reason: Error, expected: boolean) => void;
}

/** Owns one plugin worker: spawn, registration commit, calls, liveness, teardown. */
export class PluginSupervisor {
  private state: SupervisorState = "spawning";
  private worker: Worker | undefined;
  private rpc: BirpcReturn<WorkerFns, HostFns> | undefined;
  private pingTimer: NodeJS.Timeout | undefined;
  private misses = 0;
  private stoppedByHost = false;

  constructor(private readonly options: PluginSupervisorOptions) {}

  get pluginId(): string {
    return this.options.data.pluginId;
  }

  get currentState(): SupervisorState {
    return this.state;
  }

  isRunning(): boolean {
    return this.state === "running";
  }

  async start(): Promise<void> {
    const { startTimeoutMs } = this.options.config;
    try {
      await this.spawn();
      this.state = "starting";
      const raw = await withDeadline(
        this.requireRpc().start(),
        startTimeoutMs,
        () => new Error(`plugin start timed out after ${startTimeoutMs}ms`),
      );
      this.commit(pluginRegistrationsSchema.parse(raw));
    } catch (error) {
      this.die(toError(error));
      throw error;
    }
    if (this.currentState !== "starting") {
      throw new Error("plugin worker exited during start");
    }
    this.state = "running";
    this.startPing();
  }

  async stop(): Promise<void> {
    if (this.state === "dead" || this.state === "stopping") {
      return;
    }
    this.state = "stopping";
    this.stoppedByHost = true;
    this.stopPing();
    this.clearRegistrations();
    const { stopTimeoutMs } = this.options.config;
    try {
      await withDeadline(
        this.requireRpc().stop(),
        stopTimeoutMs,
        () => new Error(`plugin stop timed out after ${stopTimeoutMs}ms`),
      );
    } catch (error) {
      this.options.hostFns.log("error", `stop failed: ${toError(error).message}`);
    }
    this.die(new Error("plugin stopped"));
  }

  async invoke(handlerId: number, payload: unknown): Promise<unknown> {
    if (this.state !== "running") {
      throw new Error("plugin is not running");
    }
    const { invokeTimeoutMs } = this.options.config;
    return withDeadline(
      this.requireRpc().invoke(handlerId, payload),
      invokeTimeoutMs,
      () =>
        new AppException(ErrorCode.PLUGIN_TIMEOUT, { detail: "Plugin did not respond in time." }),
    );
  }

  private async spawn(): Promise<void> {
    // birpc is ESM-only; loading it lazily keeps this module importable from CommonJS test runners.
    const { createBirpc } = await import("birpc");
    const { data, config, hostFns } = this.options;
    const ext = extname(__filename);
    const entry = join(__dirname, "worker", `plugin-worker.entry${ext}`);
    // Parent execArgv (--test, --inspect) must not leak into the worker.
    const isTs = ext === ".ts";
    const worker = new Worker(entry, {
      workerData: data,
      execArgv: isTs ? ["-r", "ts-node/register"] : [],
      env: isTs ? { ...process.env, TS_NODE_TRANSPILE_ONLY: "1" } : process.env,
      resourceLimits: { maxOldGenerationSizeMb: config.maxOldGenerationSizeMb },
    });
    this.worker = worker;
    this.rpc = createBirpc<WorkerFns, HostFns>(hostFns, {
      post: (message) => {
        worker.postMessage(message);
      },
      on: (listener) => {
        worker.on("message", listener);
      },
      off: (listener) => {
        worker.off("message", listener);
      },
      timeout: -1,
      onGeneralError: replyErrorHandler((message) => {
        hostFns.log("error", message);
      }),
    });
    worker.on("error", (error: Error) => {
      this.die(error);
    });
    worker.on("exit", (code) => {
      this.die(new Error(`plugin worker exited with code ${code}`));
    });
  }

  private commit(registrations: PluginRegistrations): void {
    const { routes, commands, roomTypes, channels } = this.options;
    const pluginId = this.pluginId;
    try {
      for (const route of registrations.routes) {
        routes.register(pluginId, {
          method: route.method,
          path: route.path,
          auth: route.auth,
          scope: route.scope,
          roomKinds: route.roomKinds,
          handle: (req) => this.invoke(route.handlerId, req),
        });
      }
      for (const command of registrations.commands) {
        commands.register(pluginId, {
          name: command.name,
          description: command.description,
          handle: (cmd) => this.invoke(command.handlerId, cmd),
        });
      }
      for (const { type } of registrations.roomTypes) {
        roomTypes.register(pluginId, type);
      }
      for (const { name, scope, roomKinds, authorizeHandlerId } of registrations.channels) {
        channels.register(pluginId, {
          name,
          scope,
          roomKinds,
          authorize:
            authorizeHandlerId === undefined
              ? undefined
              : (ctx) => this.invoke(authorizeHandlerId, ctx),
        });
      }
    } catch (error) {
      this.clearRegistrations();
      throw error;
    }
  }

  private startPing(): void {
    const { pingIntervalMs, pingMaxMisses } = this.options.config;
    this.misses = 0;
    this.pingTimer = setInterval(() => {
      void this.pingOnce(pingIntervalMs, pingMaxMisses);
    }, pingIntervalMs);
    this.pingTimer.unref();
  }

  private async pingOnce(intervalMs: number, maxMisses: number): Promise<void> {
    if (this.state !== "running") {
      return;
    }
    try {
      await withDeadline(this.requireRpc().ping(), intervalMs, () => new Error("ping timed out"));
      this.misses = 0;
    } catch {
      if (!this.isRunning()) {
        return;
      }
      this.misses += 1;
      if (this.misses >= maxMisses) {
        this.die(new Error(`plugin worker unresponsive after ${this.misses} missed pings`));
      }
    }
  }

  private stopPing(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = undefined;
    }
  }

  private clearRegistrations(): void {
    this.options.routes.removeAll(this.pluginId);
    this.options.commands.removeAll(this.pluginId);
    this.options.roomTypes.clear(this.pluginId);
    this.options.channels.clear(this.pluginId);
  }

  private die(reason: Error): void {
    if (this.state === "dead") {
      return;
    }
    this.state = "dead";
    this.stopPing();
    this.clearRegistrations();
    this.rpc?.$close(reason);
    void this.worker?.terminate().catch(() => undefined);
    this.options.onExit?.(reason, this.stoppedByHost);
  }

  private requireRpc(): BirpcReturn<WorkerFns, HostFns> {
    if (!this.rpc) {
      throw new Error("plugin worker is not spawned");
    }
    return this.rpc;
  }
}

function withDeadline<T>(promise: Promise<T>, ms: number, onTimeout: () => Error): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(onTimeout());
    }, ms);
    timer.unref();
  });
  return Promise.race([promise, timeout]).finally(() => {
    clearTimeout(timer);
  });
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
