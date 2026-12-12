import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { Controller, Get, type INestApplication, VersioningType } from "@nestjs/common";
import { type NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";

import { AllExceptionsFilter } from "../../src/common/filters/all-exceptions.filter";
import { registerWebEdge } from "../../src/web/web-edge";

export const INDEX_HTML = `<!doctype html><title>panel</title><!--${"x".repeat(400)}-->`;
export const ASSET_PATH = "/assets/index-abc123.js";
export const ASSET_JS = `console.log("panel");//${"x".repeat(400)}`;

@Controller()
class ProbeController {
  @Get("probe")
  probe(): { ok: boolean } {
    return { ok: true };
  }
}

export function createPanelDir(files: Record<string, string | Buffer> = {}): string {
  const dir = mkdtempSync(join(tmpdir(), "abinest-panel-"));
  const all = {
    "index.html": INDEX_HTML,
    [ASSET_PATH.slice(1)]: ASSET_JS,
    "favicon.svg": "<svg xmlns='http://www.w3.org/2000/svg'/>",
    "favicon.ico": "not really an icon",
    "apple-touch-icon.png": "not really a png",
    "sounds/bell.mp3": "not really audio",
    ...files,
  };
  for (const [name, content] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  return dir;
}

export function removePanelDir(dir: string): void {
  rmSync(dir, { recursive: true, force: true });
}

export async function createPanelApp(panelDir: string): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ controllers: [ProbeController] }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  registerWebEdge(app, { panelDir, callsConfigured: false, liveKit: { url: "" } });
  app.setGlobalPrefix("api");
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: "1" });
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.init();
  return app;
}
