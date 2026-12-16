import { type AppConfigService } from "../../src/config/app-config.service";
import {
  type FsWatcher,
  PluginFileWatcher,
  type WatchFn,
} from "../../src/plugins/plugin-file-watcher";
import { type PluginHost } from "../../src/plugins/plugin-host";
import { PluginWatcher } from "../../src/plugins/plugin-watcher";
import { type PluginsService } from "../../src/plugins/plugins.service";

jest.mock("../../src/prisma/prisma.service", () => ({ PrismaService: class PrismaService {} }));

type Listener = (path: string) => void;

function fakeWatch() {
  const listeners: Listener[] = [];
  const close = jest.fn().mockResolvedValue(undefined);
  const watcher: FsWatcher = {
    on: (_event, listener) => {
      listeners.push(listener);
      return watcher;
    },
    close,
  };
  const watch = jest.fn<ReturnType<WatchFn>, Parameters<WatchFn>>(() => watcher);
  return { watch, close, emit: (path: string) => listeners.forEach((l) => l(path)) };
}

function plugin(id: string) {
  return {
    pluginId: id,
    root: `/plugins/${id}`,
    manifest: { id, version: "0.0.1", engines: { core: "^0.2.0", sdk: "^0.2.0" } },
  };
}

describe("PluginFileWatcher", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("watches explicit dist and manifest paths", () => {
    const fake = fakeWatch();
    new PluginFileWatcher(jest.fn(), fake.watch, 300).start([plugin("a"), plugin("b")]);
    expect(fake.watch).toHaveBeenCalledWith([
      "/plugins/a/dist/index.js",
      "/plugins/a/plugin.json",
      "/plugins/b/dist/index.js",
      "/plugins/b/plugin.json",
    ]);
  });

  it("reloads once after one write", async () => {
    const fake = fakeWatch();
    const reload = jest.fn().mockResolvedValue(undefined);
    new PluginFileWatcher(reload, fake.watch, 300).start([plugin("a")]);
    fake.emit("/plugins/a/dist/index.js");
    await jest.advanceTimersByTimeAsync(299);
    expect(reload).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(1);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledWith("a");
  });

  it("collapses a burst into one reload", async () => {
    const fake = fakeWatch();
    const reload = jest.fn().mockResolvedValue(undefined);
    new PluginFileWatcher(reload, fake.watch, 300).start([plugin("a")]);
    for (let i = 0; i < 5; i += 1) {
      fake.emit("/plugins/a/dist/index.js");
      await jest.advanceTimersByTimeAsync(100);
    }
    fake.emit("/plugins/a/plugin.json");
    await jest.advanceTimersByTimeAsync(1000);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("runs exactly one more reload for changes during a reload", async () => {
    const fake = fakeWatch();
    let finish: () => void = () => undefined;
    const reload = jest
      .fn()
      .mockImplementationOnce(() => new Promise<void>((resolve) => (finish = resolve)))
      .mockResolvedValue(undefined);
    new PluginFileWatcher(reload, fake.watch, 300).start([plugin("a")]);
    fake.emit("/plugins/a/dist/index.js");
    await jest.advanceTimersByTimeAsync(300);
    expect(reload).toHaveBeenCalledTimes(1);

    fake.emit("/plugins/a/dist/index.js");
    fake.emit("/plugins/a/dist/index.js");
    await jest.advanceTimersByTimeAsync(1000);
    expect(reload).toHaveBeenCalledTimes(1);

    finish();
    await jest.advanceTimersByTimeAsync(1000);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("reloads plugins independently", async () => {
    const fake = fakeWatch();
    const reload = jest.fn().mockResolvedValue(undefined);
    new PluginFileWatcher(reload, fake.watch, 300).start([plugin("a"), plugin("b")]);
    fake.emit("/plugins/b/dist/index.js");
    await jest.advanceTimersByTimeAsync(300);
    expect(reload.mock.calls).toEqual([["b"]]);
  });

  it("logs a failed reload and keeps reloading later", async () => {
    const fake = fakeWatch();
    const reload = jest.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValue(undefined);
    new PluginFileWatcher(reload, fake.watch, 300).start([plugin("a")]);
    fake.emit("/plugins/a/dist/index.js");
    await jest.advanceTimersByTimeAsync(300);
    fake.emit("/plugins/a/dist/index.js");
    await jest.advanceTimersByTimeAsync(300);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it("stops reloading after close", async () => {
    const fake = fakeWatch();
    const reload = jest.fn().mockResolvedValue(undefined);
    const watcher = new PluginFileWatcher(reload, fake.watch, 300);
    watcher.start([plugin("a")]);
    fake.emit("/plugins/a/dist/index.js");
    await watcher.close();
    fake.emit("/plugins/a/dist/index.js");
    await jest.advanceTimersByTimeAsync(1000);
    expect(reload).not.toHaveBeenCalled();
    expect(fake.close).toHaveBeenCalled();
  });
});

describe("PluginWatcher gating", () => {
  class Probe extends PluginWatcher {
    loads = 0;
    protected override loadWatch(): Promise<WatchFn> {
      this.loads += 1;
      return Promise.resolve(fakeWatch().watch);
    }
  }

  function build(enabled: boolean) {
    const host = { discover: jest.fn().mockResolvedValue([plugin("a")]) };
    const probe = new Probe(
      { pluginsWatch: enabled } as unknown as AppConfigService,
      host as unknown as PluginHost,
      { reload: jest.fn() } as unknown as PluginsService,
    );
    return { probe, host };
  }

  it("does not load chokidar or discover when watching is off", async () => {
    const { probe, host } = build(false);
    await probe.onApplicationBootstrap();
    expect(probe.loads).toBe(0);
    expect(host.discover).not.toHaveBeenCalled();
    await probe.onModuleDestroy();
  });

  it("loads the watcher when watching is on", async () => {
    const { probe } = build(true);
    await probe.onApplicationBootstrap();
    expect(probe.loads).toBe(1);
    await probe.onModuleDestroy();
  });
});
