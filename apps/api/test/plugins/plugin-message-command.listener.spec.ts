import { ErrorCode, type Message } from "@abinest/contracts";
import { Logger } from "@nestjs/common";
import { EventEmitter2, EventEmitterModule } from "@nestjs/event-emitter";
import { Test, type TestingModule } from "@nestjs/testing";

import { AppException } from "../../src/common/errors/app.exception";
import { MESSAGE_CREATED_EVENT } from "../../src/messages/message-events";
import { PluginCommandRegistry } from "../../src/plugins/plugin-command-registry";
import { PluginMessageCommandListener } from "../../src/plugins/plugin-message-command.listener";

function chatMessage(overrides: Partial<Message> = {}): Message {
  return {
    id: "msg-1",
    roomId: "room-chat",
    parentId: null,
    title: "",
    body: "<command:hello>",
    sequence: 1,
    lastActivityAt: "2026-01-02T00:00:00.000Z",
    kind: "USER",
    systemEvent: null,
    subject: null,
    call: null,
    author: {
      id: "user-a",
      email: "user-a@example.com",
      name: "user-a",
      avatarUpdatedAt: null,
    },
    mentions: [],
    replyTo: null,
    attachments: [],
    createdAt: "2026-01-02T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    editedAt: null,
    embeds: [],
    ...overrides,
  };
}

const user = { userId: "user-a", role: "USER" } as const;
const bot = { userId: "bot-1", role: "BOT" } as const;

async function flushAsync(): Promise<void> {
  await new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
}

describe("PluginMessageCommandListener", () => {
  const commands = new PluginCommandRegistry();
  const handle = jest.fn();
  let moduleRef: TestingModule;
  let events: EventEmitter2;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot({ wildcard: false })],
      providers: [
        PluginMessageCommandListener,
        { provide: PluginCommandRegistry, useValue: commands },
      ],
    }).compile();
    await moduleRef.init();
    events = moduleRef.get(EventEmitter2);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    commands.removeAll("hello");
    commands.register("hello", { name: "hello", handle });
    handle.mockResolvedValue(undefined);
  });

  it("dispatches a member command token in chat", async () => {
    events.emit(MESSAGE_CREATED_EVENT, {
      room: { id: "room-chat", kind: "CHAT" },
      message: chatMessage(),
      author: user,
    });
    await flushAsync();
    expect(handle).toHaveBeenCalledWith({
      name: "hello",
      args: "",
      roomId: "room-chat",
      messageId: "msg-1",
      userId: "user-a",
    });
  });

  it("does not dispatch private rooms, BOT authors, or wait on a thrown handle", async () => {
    events.emit(MESSAGE_CREATED_EVENT, {
      room: { id: "priv-1", kind: "PRIVATE" },
      message: chatMessage({ roomId: "priv-1" }),
      author: user,
    });
    await flushAsync();
    expect(handle).not.toHaveBeenCalled();
    events.emit(MESSAGE_CREATED_EVENT, {
      room: { id: "room-chat", kind: "CHAT" },
      message: chatMessage(),
      author: bot,
    });
    await flushAsync();
    expect(handle).not.toHaveBeenCalled();
    handle.mockRejectedValue(new Error("handle boom"));
    expect(() =>
      events.emit(MESSAGE_CREATED_EVENT, {
        room: { id: "room-chat", kind: "CHAT" },
        message: chatMessage(),
        author: user,
      }),
    ).not.toThrow();
    await flushAsync();
    expect(handle).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["throws", () => handle.mockRejectedValue(new Error("handle boom"))],
    ["times out", () => handle.mockRejectedValue(new AppException(ErrorCode.PLUGIN_TIMEOUT))],
    ["has a dead worker", () => handle.mockRejectedValue(new Error("plugin is not running"))],
  ])("logs and contains a command handler that %s", async (_name, arrange) => {
    const error = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    arrange();
    const listener = moduleRef.get(PluginMessageCommandListener);
    await expect(
      listener.handle({
        room: { id: "room-chat", kind: "CHAT" },
        message: chatMessage(),
        author: user,
      }),
    ).resolves.toBeUndefined();
    expect(handle).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("command hello failed"));
    error.mockRestore();
  });

  it("logs a tagged plugin rejection from a command handler", async () => {
    const error = jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    handle.mockResolvedValue({
      pluginHttpError: { status: 409, code: "POLL_CLOSED", message: "closed" },
    });
    const listener = moduleRef.get(PluginMessageCommandListener);
    await listener.handle({
      room: { id: "room-chat", kind: "CHAT" },
      message: chatMessage(),
      author: user,
    });
    expect(error).toHaveBeenCalledWith(expect.stringContaining("POLL_CLOSED"));
    error.mockRestore();
  });

  it("dispatches nothing for a plain body, a mid-body token or typed slash text", async () => {
    for (const body of ["merhaba", "try <command:hello>", "/hello"]) {
      events.emit(MESSAGE_CREATED_EVENT, {
        room: { id: "room-chat", kind: "CHAT" },
        message: chatMessage({ body }),
        author: user,
      });
    }
    await flushAsync();
    expect(handle).not.toHaveBeenCalled();
  });

  it("passes args after the leading token", async () => {
    events.emit(MESSAGE_CREATED_EVENT, {
      room: { id: "room-chat", kind: "CHAT" },
      message: chatMessage({ body: "<command:hello> there <mention:u2>" }),
      author: user,
    });
    await flushAsync();
    expect(handle).toHaveBeenCalledWith(expect.objectContaining({ args: "there <mention:u2>" }));
  });

  it("skips unregistered command names", async () => {
    events.emit(MESSAGE_CREATED_EVENT, {
      room: { id: "room-chat", kind: "CHAT" },
      message: chatMessage({ body: "<command:shrug>" }),
      author: user,
    });
    await flushAsync();
    expect(handle).not.toHaveBeenCalled();
  });
});
