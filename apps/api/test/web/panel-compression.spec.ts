import { get, type IncomingHttpHeaders, type Server } from "node:http";
import { type AddressInfo } from "node:net";
import { brotliCompressSync, brotliDecompressSync, gunzipSync, gzipSync } from "node:zlib";

import { type INestApplication, Logger } from "@nestjs/common";

import {
  ASSET_JS,
  ASSET_PATH,
  createPanelApp,
  createPanelDir,
  INDEX_HTML,
  removePanelDir,
} from "./panel-app";

interface RawResponse {
  status: number;
  headers: IncomingHttpHeaders;
  body: Buffer;
}

function variants(name: string, content: string): Record<string, Buffer> {
  return { [`${name}.br`]: brotliCompressSync(content), [`${name}.gz`]: gzipSync(content) };
}

describe("panel precompressed responses", () => {
  let dir: string;
  let app: INestApplication;
  let port: number;

  beforeAll(async () => {
    jest.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    dir = createPanelDir({
      ...variants(ASSET_PATH.slice(1), ASSET_JS),
      ...variants("index.html", INDEX_HTML),
    });
    app = await createPanelApp(dir);
    await app.listen(0, "127.0.0.1");
    port = ((app.getHttpServer() as Server).address() as AddressInfo).port;
  });

  afterAll(async () => {
    await app.close();
    removePanelDir(dir);
    jest.restoreAllMocks();
  });

  // Not supertest: it decodes the body, and these tests are about the bytes on the wire.
  function fetchRaw(path: string, headers: Record<string, string> = {}): Promise<RawResponse> {
    return new Promise((resolve, reject) => {
      get({ host: "127.0.0.1", port, path, headers }, (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () =>
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            body: Buffer.concat(chunks),
          }),
        );
        response.on("error", reject);
      }).on("error", reject);
    });
  }

  it.each(["br", "gzip, deflate, br, zstd", "br;q=1.0, gzip;q=0.8"])(
    "sends Brotli for Accept-Encoding %s",
    async (accepted) => {
      const response = await fetchRaw(ASSET_PATH, { "Accept-Encoding": accepted });

      expect(response.status).toBe(200);
      expect(response.headers["content-encoding"]).toBe("br");
      expect(response.headers["content-type"]).toContain("javascript");
      expect(response.headers.vary).toBe("Accept-Encoding");
      expect(response.headers["content-length"]).toBe(String(response.body.byteLength));
      expect(brotliDecompressSync(response.body).toString()).toBe(ASSET_JS);
    },
  );

  it.each(["gzip", "gzip, deflate", "br;q=0, gzip"])(
    "sends gzip for Accept-Encoding %s",
    async (accepted) => {
      const response = await fetchRaw(ASSET_PATH, { "Accept-Encoding": accepted });

      expect(response.headers["content-encoding"]).toBe("gzip");
      expect(response.headers["content-type"]).toContain("javascript");
      expect(response.headers.vary).toBe("Accept-Encoding");
      expect(gunzipSync(response.body).toString()).toBe(ASSET_JS);
    },
  );

  it.each([undefined, "identity", "deflate", "br;q=0, gzip; Q=0.000"])(
    "sends the original bytes for Accept-Encoding %s",
    async (accepted) => {
      const response = await fetchRaw(
        ASSET_PATH,
        accepted === undefined ? {} : { "Accept-Encoding": accepted },
      );

      expect(response.status).toBe(200);
      expect(response.headers["content-encoding"]).toBeUndefined();
      expect(response.headers.vary).toBe("Accept-Encoding");
      expect(response.body.toString()).toBe(ASSET_JS);
    },
  );

  it("compresses the HTML document of the fallback and keeps its cache rule", async () => {
    const response = await fetchRaw("/projects", { "Accept-Encoding": "br" });

    expect(response.headers["content-encoding"]).toBe("br");
    expect(response.headers["content-type"]).toBe("text/html;charset=utf-8");
    expect(response.headers["cache-control"]).toBe("no-cache");
    expect(brotliDecompressSync(response.body).toString()).toBe(INDEX_HTML);
  });

  it("revalidates a compressed response", async () => {
    const first = await fetchRaw("/", { "Accept-Encoding": "br" });

    const second = await fetchRaw("/", {
      "Accept-Encoding": "br",
      "If-None-Match": first.headers.etag!,
    });

    expect(second.status).toBe(304);
  });

  it("sends a file without variants as it is", async () => {
    const response = await fetchRaw("/favicon.svg", { "Accept-Encoding": "br, gzip" });

    expect(response.status).toBe(200);
    expect(response.headers["content-encoding"]).toBeUndefined();
    expect(response.headers["content-type"]).toBe("image/svg+xml");
  });

  it("does not claim an encoding for a missing asset", async () => {
    const response = await fetchRaw("/assets/index-old.js", { "Accept-Encoding": "br" });

    expect(response.status).toBe(404);
    expect(response.headers["content-encoding"]).toBeUndefined();
  });
});
