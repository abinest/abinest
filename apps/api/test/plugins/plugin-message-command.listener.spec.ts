import { ErrorCode, type Message } from "@abinest/contracts";
import { Logger } from "@nestjs/common";
import { EventEmitter2, EventEmitterModule } from "@nestjs/event-emitter";
import { Test, type TestingModule } from "@nestjs/testing";

import { AppException } from "../../src/common/errors/app.exception";
import { PluginCommandRegistry } from "../../src/plugins/plugin-command-registry";
import { MESSAGE_COMMAND_EVENT } from "../../src/plugins/plugin-events";
import { PluginMessageCommandListener } from "../../src/plugins/plugin-message-command.listener";
import { PrismaService } from "../../src/prisma/prisma.service";

jest.mock("../../src/prisma/prisma.service", () => ({
  PrismaService: class PrismaService {},
}));

function chatMessage(overrides: Partial<Message> = {}): Message {
  return {
    id: "msg-1",
    roomId: "room-chat",
    parentId: null,
    title: "",
    body: "/hello",
    sequence: 1,
    lastActivityAt: "2026-01-02T00:00:00.000Z",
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
    ...overrides,
  };
}

async function flushAsync(): Promise<void> {
  await new Promise<void>((resolve) => {
    setImmediate(resolve);
  });
}

describe("PluginMessageCommandListener", () => {
  const prisma = {
    user: { findUnique: jest.fn() },
  };
  const commands = new PluginCommandRegistry();
  const handle = jest.fn();
  let moduleRef: TestingModule;
  let events: EventEmitter2;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot({ wildcard: false })],
      providers: [
        PluginMessageCommandListener,
        { provide: PrismaService, useValue: prisma },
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

  it("dispatches a member /hello in chat", async () => {
    prisma.user.findUnique.mockResolvedValue({ role: "USER" });
    events.emit(MESSAGE_COMMAND_EVENT, {
      room: { id: "room-chat", kind: "CHAT" },
      message: chatMessage(),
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
    prisma.user.findUnique.mockResolvedValue({ role: "USER" });
    events.emit(MESSAGE_COMMAND_EVENT, {
      room: { id: "priv-1", kind: "PRIVATE" },
      message: chatMessage({ roomId: "priv-1" }),
    });
    await flushAsync();
    expect(handle).not.toHaveBeenCalled();
    expect(prisma.user.findUnique).not.toHaveBeenCalled();

    prisma.user.findUnique.mockResolvedValue({ role: "BOT" });
    events.emit(MESSAGE_COMMAND_EVENT, {
      room: { id: "room-chat", kind: "CHAT" },
      message: chatMessage({ body: "/hello" }),
    });
    await flushAsync();
    expect(handle).not.toHaveBeenCalled();

    prisma.user.findUnique.mockResolvedValue({ role: "USER" });
    handle.mockRejectedValue(new Error("handle boom"));
    expect(() =>
      events.emit(MESSAGE_COMMAND_EVENT, {
        room: { id: "room-chat", kind: "CHAT" },
        message: chatMessage(),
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
    prisma.user.findUnique.mockResolvedValue({ role: "USER" });
    arrange();
    const listener = moduleRef.get(PluginMessageCommandListener);
    await expect(
      listener.handle({
        room: { id: "room-chat", kind: "CHAT" },
        message: chatMessage(),
      }),
    ).resolves.toBeUndefined();
    expect(handle).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("command hello failed"));
    error.mockRestore();
  });

  it("skips unknown slash names", async () => {
    prisma.user.findUnique.mockResolvedValue({ role: "USER" });
    events.emit(MESSAGE_COMMAND_EVENT, {
      room: { id: "room-chat", kind: "CHAT" },
      message: chatMessage({ body: "/shrug" }),
    });
    await flushAsync();
    expect(handle).not.toHaveBeenCalled();
  });
});
