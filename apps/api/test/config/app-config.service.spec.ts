import { join } from "node:path";

import { type ConfigService } from "@nestjs/config";

import { AppConfigService } from "../../src/config/app-config.service";
import { type Env } from "../../src/config/env.schema";

function configWith(values: Partial<Record<keyof Env, unknown>>): AppConfigService {
  const config = { get: (key: keyof Env) => values[key] } as unknown as ConfigService<Env, true>;
  return new AppConfigService(config);
}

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
