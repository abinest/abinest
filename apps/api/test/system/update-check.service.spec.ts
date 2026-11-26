import { Logger } from "@nestjs/common";
import { createCache } from "cache-manager";

import { type AppConfigService } from "../../src/config/app-config.service";
import { UpdateCheckService } from "../../src/system/update-check.service";
import { type SystemSettingsService } from "../../src/system-settings/system-settings.service";

const RELEASE_URL = "https://api.github.com/repos/abinest/abinest/releases/latest";
const HOUR_MS = 60 * 60 * 1000;

interface Options {
  current?: string;
  enabled?: boolean;
  nodeEnv?: "development" | "test" | "production";
  pluginRegistryToken?: string;
}

function release(tag: string, extra: Record<string, unknown> = {}): Response {
  return new Response(
    JSON.stringify({
      tag_name: tag,
      html_url: `https://github.com/abinest/abinest/releases/tag/${tag}`,
      draft: false,
      prerelease: false,
      ...extra,
    }),
    { status: 200 },
  );
}

function createService(options: Options = {}) {
  const fetchFn = jest.fn<Promise<Response>, [URL, RequestInit]>();
  const config = { nodeEnv: options.nodeEnv ?? "production" } as unknown as AppConfigService;
  const groups = {
    updates: { checkEnabled: options.enabled ?? true },
    plugins: { registryToken: options.pluginRegistryToken },
  };
  // Test double: the service reads groups by key; mutating `groups` simulates an admin write.
  const settings = {
    get: (group: keyof typeof groups) => groups[group],
  } as unknown as SystemSettingsService;
  const service = new UpdateCheckService(
    config,
    settings,
    fetchFn,
    options.current ?? "1.3.2",
    createCache(),
  );
  // Moves only the clock the cache reads for expiry; no pending timers fire.
  const advance = (ms: number) => {
    jest.setSystemTime(Date.now() + ms);
  };
  return { service, fetchFn, advance, groups };
}

describe("UpdateCheckService", () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date("2026-11-25T08:00:00.000Z"), advanceTimers: true });
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe("comparison", () => {
    it.each([
      ["1.3.2", "1.4.0", "available"],
      ["1.4.0", "1.4.0", "current"],
      ["1.5.0", "1.4.0", "current"],
      ["1.9.0", "1.10.0", "available"],
    ])("running %s against latest %s is %s", async (current, latest, status) => {
      const { service, fetchFn } = createService({ current });
      fetchFn.mockResolvedValue(release(latest));

      await expect(service.getStatus()).resolves.toMatchObject({ status, current, latest });
    });

    it("reports the release URL and the check time", async () => {
      const { service, fetchFn } = createService();
      fetchFn.mockResolvedValue(release("1.4.0"));

      await expect(service.getStatus()).resolves.toEqual({
        status: "available",
        current: "1.3.2",
        latest: "1.4.0",
        releaseUrl: "https://github.com/abinest/abinest/releases/tag/1.4.0",
        checkedAt: "2026-11-25T08:00:00.000Z",
      });
    });
  });

  describe("release tags", () => {
    it("strips one leading v", async () => {
      const { service, fetchFn } = createService();
      fetchFn.mockResolvedValue(release("v1.4.0"));

      await expect(service.getStatus()).resolves.toMatchObject({ latest: "1.4.0" });
    });

    it.each(["nightly", "1.4", "1.4.0-rc.1", "vv1.4.0"])(
      "treats tag %s as a failed lookup",
      async (tag) => {
        const { service, fetchFn } = createService();
        fetchFn.mockResolvedValue(release(tag));

        await expect(service.getStatus()).resolves.toMatchObject({
          status: "unknown",
          latest: null,
        });
      },
    );

    it("ignores a draft or prerelease body", async () => {
      const { service, fetchFn } = createService();
      fetchFn.mockResolvedValue(release("1.4.0", { prerelease: true }));

      await expect(service.getStatus()).resolves.toMatchObject({ status: "unknown" });
    });
  });

  describe("skips", () => {
    it.each<[string, Options]>([
      ["disabled by setting", { enabled: false }],
      ["development", { nodeEnv: "development" }],
      ["a snapshot build", { current: "0.2.0-snapshot-20261125" }],
    ])("reports unknown without a request when %s", async (_label, options) => {
      const { service, fetchFn } = createService(options);

      await expect(service.getStatus()).resolves.toEqual({
        status: "unknown",
        current: options.current ?? "1.3.2",
        latest: null,
        releaseUrl: null,
        checkedAt: null,
      });
      expect(fetchFn).not.toHaveBeenCalled();
    });
  });

  describe("on demand and caching", () => {
    it("makes no request when constructed", () => {
      const { fetchFn } = createService();

      expect(fetchFn).not.toHaveBeenCalled();
    });

    it("reuses a fresh result", async () => {
      const { service, fetchFn, advance } = createService();
      fetchFn.mockResolvedValue(release("1.4.0"));
      await service.getStatus();

      advance(2 * HOUR_MS);
      await service.getStatus();

      expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it("refreshes a result older than 24 hours", async () => {
      const { service, fetchFn, advance } = createService();
      fetchFn.mockResolvedValueOnce(release("1.4.0")).mockResolvedValueOnce(release("1.5.0"));
      await service.getStatus();

      advance(25 * HOUR_MS);

      await expect(service.getStatus()).resolves.toMatchObject({ latest: "1.5.0" });
      expect(fetchFn).toHaveBeenCalledTimes(2);
    });

    it("shares one request between concurrent callers", async () => {
      const { service, fetchFn } = createService();
      let resolve: (response: Response) => void = () => undefined;
      fetchFn.mockReturnValue(
        new Promise<Response>((done) => {
          resolve = done;
        }),
      );

      const first = service.getStatus();
      const second = service.getStatus();
      resolve(release("1.4.0"));

      await expect(Promise.all([first, second])).resolves.toEqual([
        expect.objectContaining({ latest: "1.4.0" }),
        expect.objectContaining({ latest: "1.4.0" }),
      ]);
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });
  });

  describe("failures", () => {
    it("reports unknown when the first lookup fails", async () => {
      const { service, fetchFn } = createService();
      fetchFn.mockRejectedValue(new Error("network down"));

      await expect(service.getStatus()).resolves.toMatchObject({
        status: "unknown",
        latest: null,
        releaseUrl: null,
        checkedAt: null,
      });
    });

    it.each([
      ["a non-success response", () => new Response("nope", { status: 503 })],
      ["an unreadable body", () => new Response("{}", { status: 200 })],
    ])("treats %s as a failed lookup", async (_label, response) => {
      const { service, fetchFn } = createService();
      fetchFn.mockResolvedValue(response());

      await expect(service.getStatus()).resolves.toMatchObject({ status: "unknown" });
    });

    it("keeps the last good result and its check time after a failure", async () => {
      const { service, fetchFn, advance } = createService();
      fetchFn.mockResolvedValueOnce(release("1.4.0")).mockRejectedValueOnce(new Error("down"));
      await service.getStatus();

      advance(25 * HOUR_MS);

      await expect(service.getStatus()).resolves.toMatchObject({
        status: "available",
        latest: "1.4.0",
        checkedAt: "2026-11-25T08:00:00.000Z",
      });
    });

    it("waits 15 minutes after a failure before retrying", async () => {
      const { service, fetchFn, advance } = createService();
      fetchFn.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(release("1.4.0"));
      await service.getStatus();

      advance(10 * 60 * 1000);
      await service.getStatus();
      expect(fetchFn).toHaveBeenCalledTimes(1);

      advance(6 * 60 * 1000);
      await expect(service.getStatus()).resolves.toMatchObject({ latest: "1.4.0" });
      expect(fetchFn).toHaveBeenCalledTimes(2);
    });
  });

  describe("setting changes", () => {
    it("runs a lookup after the check is re-enabled, without a restart", async () => {
      const { service, fetchFn, groups } = createService({ enabled: false });
      fetchFn.mockResolvedValue(release("1.4.0"));

      await expect(service.getStatus()).resolves.toMatchObject({ status: "unknown" });
      expect(fetchFn).not.toHaveBeenCalled();

      groups.updates.checkEnabled = true;

      await expect(service.getStatus()).resolves.toMatchObject({ status: "available" });
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });
  });

  describe("request", () => {
    it("calls the fixed abinest release URL without credentials", async () => {
      const { service, fetchFn } = createService({ pluginRegistryToken: "github_pat_secret" });
      fetchFn.mockResolvedValue(release("1.4.0"));

      await service.getStatus();

      expect(fetchFn).toHaveBeenCalledTimes(1);
      const [url, init] = fetchFn.mock.calls[0];
      expect(url.toString()).toBe(RELEASE_URL);
      // The service always passes a plain header record.
      const headers = init.headers as Record<string, string>;
      expect(headers).not.toHaveProperty("Authorization");
      expect(headers["User-Agent"]).toBe("abinest-api");
      expect(init.signal).toBeInstanceOf(AbortSignal);
    });
  });
});
