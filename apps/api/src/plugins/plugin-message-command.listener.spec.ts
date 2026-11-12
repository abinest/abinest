import { type Message } from "@app/contracts";

import { type PrismaService } from "../prisma/prisma.service";

import { PluginCommandRegistry } from "./plugin-command-registry";
import { PluginEventDispatcher } from "./plugin-event-dispatcher";
import { MESSAGE_COMMAND_EVENT } from "./plugin-events";
import { PluginMessageCommandListener } from "./plugin-message-command.listener";

jest.mock("../prisma/prisma.service", () => ({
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
  const events = new PluginEventDispatcher();
  new PluginMessageCommandListener(events, prisma as unknown as PrismaService, commands);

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
