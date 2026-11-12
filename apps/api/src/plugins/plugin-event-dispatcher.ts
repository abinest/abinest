import { Injectable, Logger } from "@nestjs/common";

export type PluginEventHandler<T = unknown> = (payload: T) => unknown;

@Injectable()
export class PluginEventDispatcher {
  private readonly logger = new Logger(PluginEventDispatcher.name);
  private readonly handlers = new Map<string, Set<PluginEventHandler>>();

  on<T>(event: string, handler: PluginEventHandler<T>): void {
    let set = this.handlers.get(event);
    if (!set) {
      set = new Set();
      this.handlers.set(event, set);
    }
    set.add(handler);
  }

  emit<T>(event: string, payload: T): void {
    const set = this.handlers.get(event);
    if (!set) {
      return;
    }
    for (const handler of set) {
      void Promise.resolve()
        .then(() => handler(payload))
        .catch((error: unknown) => {
          const text = error instanceof Error ? error.message : String(error);
          this.logger.error(`plugin event ${event} failed: ${text}`);
        });
    }
  }
}
