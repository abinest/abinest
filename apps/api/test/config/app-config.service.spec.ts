import { join } from "node:path";

import { type ConfigService } from "@nestjs/config";

import { AppConfigService } from "../../src/config/app-config.service";
import { deriveSecretKey } from "../../src/config/derive-key";
import { type Env } from "../../src/config/env.schema";

function configWith(values: Partial<Record<keyof Env, unknown>>): AppConfigService {
  const config = { get: (key: keyof Env) => values[key] } as unknown as ConfigService<Env, true>;
  return new AppConfigService(config);
}

describe("AppConfigService.deriveKey", () => {
  it("derives from APP_SECRET once per purpose", () => {
    const config = configWith({ APP_SECRET: "x".repeat(32) });

    expect(config.deriveKey("csrf")).toEqual(deriveSecretKey("x".repeat(32), "csrf"));
    expect(config.deriveKey("csrf")).toBe(config.deriveKey("csrf"));
  });
});

describe("AppConfigService.pluginsDir", () => {
  const apiRoot = join(__dirname, "../..");

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("defaults to data/plugins under the api package root", () => {
    expect(configWith({}).pluginsDir).toBe(join(apiRoot, "data", "plugins"));
  });

  it("does not depend on the working directory", () => {
    const cwd = jest.spyOn(process, "cwd");
    cwd.mockReturnValue(apiRoot);
    const fromApp = configWith({}).pluginsDir;
    cwd.mockReturnValue(join(apiRoot, "../.."));
    const fromRepoRoot = configWith({}).pluginsDir;

    expect(fromApp).toBe(fromRepoRoot);
    expect(fromApp).toBe(join(apiRoot, "data", "plugins"));
  });

  it("lets an explicit directory win", () => {
    expect(configWith({ PLUGINS_DIR: "/srv/plugins" }).pluginsDir).toBe("/srv/plugins");
  });
});

describe("AppConfigService.panelDir", () => {
  const apiRoot = join(__dirname, "../..");

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("is public under the api package root, whatever the working directory", () => {
    jest.spyOn(process, "cwd").mockReturnValue(join(apiRoot, "../.."));

    expect(configWith({}).panelDir).toBe(join(apiRoot, "public"));
  });
});

describe("AppConfigService.pluginsWatch", () => {
  it("defaults to true in development", () => {
    expect(configWith({ NODE_ENV: "development" }).pluginsWatch).toBe(true);
  });

  it("defaults to false in production and test", () => {
    expect(configWith({ NODE_ENV: "production" }).pluginsWatch).toBe(false);
    expect(configWith({ NODE_ENV: "test" }).pluginsWatch).toBe(false);
  });

  it("lets an explicit false win in development", () => {
    expect(configWith({ NODE_ENV: "development", PLUGINS_WATCH: "false" }).pluginsWatch).toBe(
      false,
    );
  });

  it("lets an explicit true win in production", () => {
    expect(configWith({ NODE_ENV: "production", PLUGINS_WATCH: "true" }).pluginsWatch).toBe(true);
  });
});

describe("AppConfigService.storage", () => {
  const apiRoot = join(__dirname, "../..");

  it("defaults the fs root to data/storage under the api package root", () => {
    expect(configWith({ STORAGE_DRIVER: "fs" }).storage).toEqual({
      driver: "fs",
      dir: join(apiRoot, "data", "storage"),
    });
  });

  it("resolves a relative STORAGE_DIR against the working directory", () => {
    expect(configWith({ STORAGE_DRIVER: "fs", STORAGE_DIR: "files" }).storage).toEqual({
      driver: "fs",
      dir: join(process.cwd(), "files"),
    });
  });

  it("keeps an absolute STORAGE_DIR", () => {
    expect(configWith({ STORAGE_DRIVER: "fs", STORAGE_DIR: "/mnt/uploads" }).storage).toEqual({
      driver: "fs",
      dir: "/mnt/uploads",
    });
  });

  it("returns the connection settings for s3", () => {
    const config = configWith({
      STORAGE_DRIVER: "s3",
      STORAGE_ENDPOINT: "http://localhost:9000",
      STORAGE_REGION: "eu-central-1",
      STORAGE_ACCESS_KEY_ID: "access",
      STORAGE_SECRET_ACCESS_KEY: "secret",
      STORAGE_BUCKET: "uploads",
      STORAGE_FORCE_PATH_STYLE: false,
      STORAGE_DIR: "/ignored",
    });

    expect(config.storageDriver).toBe("s3");
    expect(config.storage).toEqual({
      driver: "s3",
      endpoint: "http://localhost:9000",
      region: "eu-central-1",
      accessKeyId: "access",
      secretAccessKey: "secret",
      bucket: "uploads",
      forcePathStyle: false,
    });
  });

  it("lists the names of the set S3 connection variables without their values", () => {
    expect(configWith({}).setS3VariableNames).toEqual([]);
    expect(
      configWith({
        STORAGE_BUCKET: "uploads",
        STORAGE_SECRET_ACCESS_KEY: "secret",
        STORAGE_REGION: "us-east-1",
        STORAGE_FORCE_PATH_STYLE: true,
      }).setS3VariableNames,
    ).toEqual(["STORAGE_BUCKET", "STORAGE_SECRET_ACCESS_KEY"]);
  });
});

describe("AppConfigService voice calls", () => {
  it("is disabled without LiveKit variables and refuses to read their config", () => {
    const config = configWith({});

    expect(config.callsConfigured).toBe(false);
    expect(() => config.liveKit).toThrow(/Voice calls is disabled/);
  });

  it("stays disabled with only a leftover LIVEKIT_PUBLIC_URL", () => {
    const leftover = { LIVEKIT_PUBLIC_URL: "wss://chat.example.com/livekit" };

    expect(configWith(leftover as Partial<Record<keyof Env, unknown>>).callsConfigured).toBe(false);
  });

  it("exposes the LiveKit config when enabled", () => {
    const config = configWith({
      LIVEKIT_URL: "http://livekit:7880",
      LIVEKIT_API_KEY: "key",
      LIVEKIT_API_SECRET: "secret",
    });

    expect(config.callsConfigured).toBe(true);
    expect(config.liveKit).toEqual({
      url: "http://livekit:7880",
      apiKey: "key",
      apiSecret: "secret",
    });
  });
});
