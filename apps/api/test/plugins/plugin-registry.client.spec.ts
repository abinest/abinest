import { ErrorCode } from "@abinest/contracts";
import { Logger } from "@nestjs/common";
import { createCache } from "cache-manager";

import { type AppException } from "../../src/common/errors/app.exception";
import { PluginRegistryClient } from "../../src/plugins/plugin-registry.client";
import { type SystemSettingsService } from "../../src/system-settings/system-settings.service";

const TOKEN = "github_pat_secret";
const INDEX_URL = "https://api.github.com/repos/abinest/plugin-registry/contents/index.json";
const ASSET_URL = "https://api.github.com/repos/abinest/hello-plugin/releases/assets/123";
const SIGNED_URL = "https://release-assets.githubusercontent.com/signed?sig=abc";

const index = { formatVersion: 1, plugins: {} };

type FetchCall = [URL, RequestInit];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

interface RegistryOptions {
  repository?: string;
  /** Undefined covers both an unset and an unreadable stored token. */
  token?: string;
  cacheTtlSeconds?: number;
}

function createClient(registry: RegistryOptions = {}) {
  const fetchFn = jest.fn<Promise<Response>, [URL, RequestInit]>();
  const plugins = {
    registryRepo: registry.repository ?? "abinest/plugin-registry",
    registryToken: registry.token,
    registryCacheTtlSeconds: registry.cacheTtlSeconds ?? 300,
  };
  // Test double: the client only reads the "plugins" group, and reads it on every use.
  const settings = { get: () => plugins } as unknown as SystemSettingsService;
  const client = new PluginRegistryClient(settings, fetchFn, createCache());
  return { client, fetchFn, plugins };
}

function headersOf(call: FetchCall | undefined): Record<string, string> {
  return (call?.[1].headers ?? {}) as Record<string, string>;
}

function expectCode(code: ErrorCode) {
  return { code } satisfies Partial<AppException>;
}

describe("PluginRegistryClient.getIndex", () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date("2026-11-18T10:00:00Z") });
    warn = jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("reads index.json through the contents API", async () => {
    const { client, fetchFn } = createClient();
    fetchFn.mockResolvedValue(json(index));
    await expect(client.getIndex()).resolves.toEqual(index);
    const [url] = fetchFn.mock.calls[0] ?? [];
    expect(String(url)).toBe(INDEX_URL);
    expect(headersOf(fetchFn.mock.calls[0])).toMatchObject({
      Accept: "application/vnd.github.raw+json",
    });
  });

  it("serves the cache inside the TTL and refetches after it", async () => {
    const { client, fetchFn } = createClient({ cacheTtlSeconds: 300 });
    fetchFn.mockImplementation(async () => json(index));
    await client.getIndex();
    jest.advanceTimersByTime(299_000);
    await client.getIndex();
    expect(fetchFn).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(2_000);
    await client.getIndex();
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("refetches every time when the TTL is 0", async () => {
    const { client, fetchFn } = createClient({ cacheTtlSeconds: 0 });
    fetchFn.mockImplementation(async () => json(index));
    await client.getIndex();
    await client.getIndex();
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("skips the TTL when fresh is requested", async () => {
    const { client, fetchFn } = createClient();
    fetchFn.mockImplementation(async () => json(index));
    await client.getIndex();
    await client.getIndex({ fresh: true });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("serves the stale index when GitHub fails after a good read", async () => {
    const { client, fetchFn } = createClient({ cacheTtlSeconds: 0 });
    fetchFn.mockResolvedValueOnce(json(index)).mockResolvedValueOnce(json({}, 500));
    await client.getIndex();
    await expect(client.getIndex()).resolves.toEqual(index);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("500"));
  });

  it("serves the last good index after the TTL expired and GitHub fails", async () => {
    const { client, fetchFn } = createClient({ cacheTtlSeconds: 300 });
    fetchFn.mockResolvedValueOnce(json(index)).mockResolvedValueOnce(json({}, 503));
    await client.getIndex();
    jest.advanceTimersByTime(301_000);
    await expect(client.getIndex()).resolves.toEqual(index);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("serves the stale index when the new body is not a valid index", async () => {
    const { client, fetchFn } = createClient({ cacheTtlSeconds: 0 });
    fetchFn
      .mockResolvedValueOnce(json(index))
      .mockResolvedValueOnce(json({ ...index, formatVersion: 2 }));
    await client.getIndex();
    await expect(client.getIndex()).resolves.toEqual(index);
  });

  it("is unavailable when nothing was ever read", async () => {
    const { client, fetchFn } = createClient();
    fetchFn.mockRejectedValue(new TypeError("fetch failed"));
    await expect(client.getIndex()).rejects.toMatchObject(
      expectCode(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE),
    );
  });

  it("makes one request for concurrent callers", async () => {
    const { client, fetchFn } = createClient();
    let resolve: (response: Response) => void = () => undefined;
    fetchFn.mockReturnValue(new Promise((done) => (resolve = done)));
    const both = Promise.all([client.getIndex(), client.getIndex()]);
    resolve(json(index));
    await expect(both).resolves.toEqual([index, index]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("reads a changed repository on the next call without a restart", async () => {
    const { client, fetchFn, plugins } = createClient({ cacheTtlSeconds: 300 });
    fetchFn.mockImplementation(async () => json(index));
    await client.getIndex();

    plugins.registryRepo = "acme/registry";
    await client.getIndex();

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(String(fetchFn.mock.calls[1]?.[0])).toBe(
      "https://api.github.com/repos/acme/registry/contents/index.json",
    );
  });

  it("drops the cached index when plugins settings change", async () => {
    const { client, fetchFn, plugins } = createClient({ cacheTtlSeconds: 300 });
    fetchFn.mockImplementation(async () => json(index));
    await client.getIndex();

    plugins.registryToken = TOKEN;
    await client.onSettingsChanged({ group: "plugins" });
    await client.getIndex();

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(headersOf(fetchFn.mock.calls[1]).Authorization).toBe(`Bearer ${TOKEN}`);
  });

  it("keeps the cached index when another group changes", async () => {
    const { client, fetchFn } = createClient({ cacheTtlSeconds: 300 });
    fetchFn.mockImplementation(async () => json(index));
    await client.getIndex();

    await client.onSettingsChanged({ group: "mail" });
    await client.getIndex();

    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("sends no Authorization header without a token", async () => {
    const { client, fetchFn } = createClient();
    fetchFn.mockResolvedValue(json(index));
    await client.getIndex();
    expect(headersOf(fetchFn.mock.calls[0])).not.toHaveProperty("Authorization");
  });

  it("reads anonymously when the stored token is unreadable", async () => {
    // The settings service resolves an unreadable secret to undefined.
    const { client, fetchFn } = createClient({ token: undefined });
    fetchFn.mockResolvedValue(json(index));
    await client.getIndex();
    expect(headersOf(fetchFn.mock.calls[0])).not.toHaveProperty("Authorization");
  });

  it("sends the token as a bearer and never logs it", async () => {
    const { client, fetchFn } = createClient({ token: TOKEN });
    fetchFn.mockResolvedValueOnce(json(index)).mockResolvedValue(json({}, 401));
    await client.getIndex();
    await client.getIndex({ fresh: true });
    expect(headersOf(fetchFn.mock.calls[0]).Authorization).toBe(`Bearer ${TOKEN}`);
    for (const [message] of warn.mock.calls as unknown[][]) {
      expect(String(message)).not.toContain(TOKEN);
    }
  });
});

describe("PluginRegistryClient.download", () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("follows the GitHub redirect without forwarding the token", async () => {
    const { client, fetchFn } = createClient({ token: TOKEN });
    fetchFn
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: SIGNED_URL } }))
      .mockResolvedValueOnce(new Response("archive-bytes"));
    const body = await client.download(ASSET_URL, 1024);
    expect(body.toString()).toBe("archive-bytes");
    const [first, second] = fetchFn.mock.calls;
    expect(String(first[0])).toBe(ASSET_URL);
    expect(first[1].redirect).toBe("manual");
    expect(headersOf(first)).toMatchObject({
      Accept: "application/octet-stream",
      Authorization: `Bearer ${TOKEN}`,
    });
    expect(String(second[0])).toBe(SIGNED_URL);
    expect(headersOf(second)).not.toHaveProperty("Authorization");
  });

  it("never requests an asset URL that is not on api.github.com", async () => {
    const { client, fetchFn } = createClient({ token: TOKEN });
    await expect(client.download("https://evil.example.com/a.tgz", 1024)).rejects.toMatchObject(
      expectCode(ErrorCode.PLUGIN_DOWNLOAD_FAILED),
    );
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("rejects a redirect to plain http", async () => {
    const { client, fetchFn } = createClient();
    fetchFn.mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: "http://insecure.example.com/x" } }),
    );
    await expect(client.download(ASSET_URL, 1024)).rejects.toMatchObject(
      expectCode(ErrorCode.PLUGIN_DOWNLOAD_FAILED),
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("maps a deleted release (404) to PLUGIN_DOWNLOAD_FAILED", async () => {
    const { client, fetchFn } = createClient();
    fetchFn.mockResolvedValue(new Response("Not Found", { status: 404 }));
    await expect(client.download(ASSET_URL, 1024)).rejects.toMatchObject(
      expectCode(ErrorCode.PLUGIN_DOWNLOAD_FAILED),
    );
  });

  it("aborts when content-length exceeds the limit", async () => {
    const { client, fetchFn } = createClient();
    fetchFn.mockResolvedValue(
      new Response("x".repeat(10), { headers: { "content-length": "10" } }),
    );
    await expect(client.download(ASSET_URL, 5)).rejects.toMatchObject(
      expectCode(ErrorCode.PLUGIN_DOWNLOAD_FAILED),
    );
  });

  it("aborts when the streamed body exceeds the limit", async () => {
    const { client, fetchFn } = createClient();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(4));
        controller.enqueue(new Uint8Array(4));
        controller.close();
      },
    });
    fetchFn.mockResolvedValue(new Response(stream));
    await expect(client.download(ASSET_URL, 5)).rejects.toMatchObject(
      expectCode(ErrorCode.PLUGIN_DOWNLOAD_FAILED),
    );
  });
});

describe("PluginRegistryClient.readFile", () => {
  const FILE_URL =
    "https://api.github.com/repos/abinest/plugin-registry/contents/listing/hello-plugin/icon.png";

  beforeEach(() => {
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("reads the file through the contents API with the token", async () => {
    const { client, fetchFn } = createClient({ token: TOKEN });
    fetchFn.mockResolvedValueOnce(new Response("icon-bytes"));
    const body = await client.readFile("listing/hello-plugin/icon.png", 1024);
    expect(body.toString()).toBe("icon-bytes");
    const [call] = fetchFn.mock.calls;
    expect(String(call[0])).toBe(FILE_URL);
    expect(headersOf(call)).toMatchObject({
      Accept: "application/vnd.github.raw+json",
      Authorization: `Bearer ${TOKEN}`,
    });
  });

  it("reads the configured repository", async () => {
    const { client, fetchFn } = createClient({ repository: "acme/registry" });
    fetchFn.mockResolvedValueOnce(new Response("x"));
    await client.readFile("listing/hello-plugin/CHANGELOG.md", 1024);
    expect(String(fetchFn.mock.calls[0][0])).toBe(
      "https://api.github.com/repos/acme/registry/contents/listing/hello-plugin/CHANGELOG.md",
    );
  });

  it("encodes each path segment, so a path cannot add a query or climb", async () => {
    const { client, fetchFn } = createClient();
    fetchFn.mockResolvedValueOnce(new Response("x"));
    await client.readFile("listing/hello-plugin/a b?ref=other#x%2e%2e.png", 1024);
    expect(String(fetchFn.mock.calls[0][0])).toBe(
      "https://api.github.com/repos/abinest/plugin-registry/contents/listing/hello-plugin/a%20b%3Fref%3Dother%23x%252e%252e.png",
    );
  });

  it("follows the GitHub redirect without forwarding the token", async () => {
    const { client, fetchFn } = createClient({ token: TOKEN });
    fetchFn
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: SIGNED_URL } }))
      .mockResolvedValueOnce(new Response("icon-bytes"));
    await expect(client.readFile("listing/hello-plugin/icon.png", 1024)).resolves.toEqual(
      Buffer.from("icon-bytes"),
    );
    const [first, second] = fetchFn.mock.calls;
    expect(first[1].redirect).toBe("manual");
    expect(String(second[0])).toBe(SIGNED_URL);
    expect(headersOf(second)).not.toHaveProperty("Authorization");
  });

  it("aborts past the limit", async () => {
    const { client, fetchFn } = createClient();
    fetchFn.mockResolvedValue(
      new Response("x".repeat(10), { headers: { "content-length": "10" } }),
    );
    await expect(client.readFile("listing/hello-plugin/icon.png", 5)).rejects.toMatchObject(
      expectCode(ErrorCode.PLUGIN_DOWNLOAD_FAILED),
    );
  });

  it("maps a missing file to PLUGIN_DOWNLOAD_FAILED without leaking the token", async () => {
    const { client, fetchFn } = createClient({ token: TOKEN });
    fetchFn.mockResolvedValue(new Response("Not Found", { status: 404 }));
    await expect(client.readFile("listing/hello-plugin/icon.png", 1024)).rejects.toMatchObject(
      expectCode(ErrorCode.PLUGIN_DOWNLOAD_FAILED),
    );
    for (const [message] of (Logger.prototype.warn as jest.Mock).mock.calls as unknown[][]) {
      expect(String(message)).not.toContain(TOKEN);
    }
  });
});
