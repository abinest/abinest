import {
  createServer,
  type IncomingHttpHeaders,
  type IncomingMessage,
  request,
  type Server,
  type ServerResponse,
} from "node:http";
import { type AddressInfo, connect, type Socket } from "node:net";

export interface SeenRequest {
  method: string | undefined;
  url: string | undefined;
  headers: IncomingHttpHeaders;
  body: string;
}

export interface RawResponse {
  status: number;
  headers: IncomingHttpHeaders;
  body: string;
}

export type Answer = (req: IncomingMessage, res: ServerResponse) => void;

export interface FakeLiveKit {
  server: Server;
  port: number;
  seen: SeenRequest[];
  answerWith(answer: Answer): void;
  reset(): void;
  close(): Promise<void>;
}

const ok: Answer = (_req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" }).end("success");
};

export async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return (server.address() as AddressInfo).port;
}

/** Closes a server together with the connections that would otherwise keep it open. */
export function trackConnections(server: Server): () => Promise<void> {
  const sockets = new Set<Socket>();
  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
  });
  return () =>
    new Promise((resolve) => {
      server.close(() => resolve());
      sockets.forEach((socket) => socket.destroy());
    });
}

export async function startFakeLiveKit(): Promise<FakeLiveKit> {
  const seen: SeenRequest[] = [];
  let answer = ok;
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      const { method, url, headers } = req;
      seen.push({ method, url, headers, body: Buffer.concat(chunks).toString() });
      answer(req, res);
    });
  });
  const close = trackConnections(server);
  return {
    server,
    port: await listen(server),
    seen,
    answerWith: (next) => {
      answer = next;
    },
    reset: () => {
      seen.length = 0;
      answer = ok;
    },
    close,
  };
}

export async function closedPort(): Promise<number> {
  const server = createServer();
  const port = await listen(server);
  await new Promise((resolve) => server.close(resolve));
  return port;
}

// Not supertest: it normalizes the path, and these tests are about the path that is sent.
export function rawRequest(
  port: number,
  path: string,
  options: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const outgoing = request(
      { host: "127.0.0.1", port, path, method: options.method, headers: options.headers },
      (response) => {
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => chunks.push(chunk));
        response.on("end", () =>
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headers,
            body: Buffer.concat(chunks).toString(),
          }),
        );
        response.on("error", reject);
      },
    );
    outgoing.on("error", reject);
    outgoing.end(options.body);
  });
}

export interface RawConnection {
  socket: Socket;
  closed: Promise<void>;
  received(): string;
  /** Resolves with everything received once it contains the text. */
  until(text: string): Promise<string>;
}

export function connectRaw(port: number): RawConnection {
  const socket = connect(port, "127.0.0.1");
  let data = "";
  socket.setEncoding("latin1");
  socket.on("data", (chunk: string) => {
    data += chunk;
  });
  socket.on("error", () => undefined);
  const closed = new Promise<void>((resolve) => socket.once("close", () => resolve()));
  return {
    socket,
    closed,
    received: () => data,
    until: (text) =>
      new Promise((resolve, reject) => {
        const check = () => {
          if (data.includes(text)) {
            resolve(data);
          }
        };
        socket.on("data", check);
        socket.once("close", () => reject(new Error(`closed before ${text}: ${data}`)));
        check();
      }),
  };
}

export function upgradeRequest(path: string, headers: string[] = []): string {
  return [
    `GET ${path} HTTP/1.1`,
    "Host: app.example",
    "Connection: Upgrade",
    "Upgrade: websocket",
    "Sec-WebSocket-Version: 13",
    "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==",
    ...headers,
    "",
    "",
  ].join("\r\n");
}
