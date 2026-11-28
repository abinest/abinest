import { messageMentionViewSchema, messageSchema } from "@abinest/contracts";

import { toMessage, toMessageMentions } from "../../src/messages/messages.mapper";

describe("toMessageMentions", () => {
  it("maps public identity fields including a null avatar stamp", () => {
    const views = toMessageMentions([
      {
        kind: "USER",
        userId: "bob",
        user: {
          id: "bob",
          email: "bob@example.com",
          name: "Bob",
          avatarUpdatedAt: null,
        },
      },
    ]);

    expect(views).toEqual([
      {
        userId: "bob",
        label: "Bob",
        email: "bob@example.com",
        name: "Bob",
        avatarUpdatedAt: null,
      },
    ]);
    expect(messageMentionViewSchema.safeParse(views[0]).success).toBe(true);
  });

  it("serializes Date avatarUpdatedAt to ISO", () => {
    const stamp = new Date("2026-04-01T00:00:00.000Z");
    const views = toMessageMentions([
      {
        kind: "USER",
        userId: "bob",
        user: {
          id: "bob",
          email: "bob@example.com",
          name: null,
          avatarUpdatedAt: stamp,
        },
      },
    ]);

    expect(views[0]).toMatchObject({
      userId: "bob",
      label: "bob@example.com",
      email: "bob@example.com",
      name: null,
      avatarUpdatedAt: "2026-04-01T00:00:00.000Z",
    });
    expect(messageMentionViewSchema.safeParse(views[0]).success).toBe(true);
  });

  it("rejects a mention view missing avatarUpdatedAt at the contract", () => {
    expect(
      messageMentionViewSchema.safeParse({
        userId: "bob",
        label: "Bob",
        email: "bob@example.com",
        name: "Bob",
      }).success,
    ).toBe(false);
  });
});

describe("toMessage attachments", () => {
  const createdAt = new Date("2026-01-02T00:00:00.000Z");

  function file(id: string, position: number, mimeType = "image/png") {
    return {
      position,
      file: {
        id,
        originalName: `${id}.bin`,
        mimeType,
        byteSize: 3,
        createdAt,
        storageKey: `files/${id}`,
        uploadedById: "user-a",
      },
    };
  }

  function row(attachments: ReturnType<typeof file>[] = []) {
    return {
      id: "msg-1",
      roomId: "room-1",
      parentId: null,
      title: "",
      body: "bak",
      sequence: 1,
      lastActivityAt: createdAt,
      createdAt,
      updatedAt: createdAt,
      editedAt: null,
      kind: "USER" as const,
      systemEvent: null,
      author: {
        id: "user-a",
        email: "a@example.com",
        name: "Ada",
        avatarUpdatedAt: null,
      },
      mentions: [],
      parent: null,
      attachments,
    };
  }

  it("returns an empty array when a message has no files", () => {
    const message = toMessage(row(), "CHAT");
    expect(message.attachments).toEqual([]);
    expect(messageSchema.safeParse(message).success).toBe(true);
  });

  it("maps one file and omits storage fields", () => {
    const message = toMessage(row([file("file-1", 0)]), "CHAT");
    expect(message.attachments).toEqual([
      {
        id: "file-1",
        originalName: "file-1.bin",
        mimeType: "image/png",
        byteSize: 3,
        createdAt: createdAt.toISOString(),
      },
    ]);
    expect(message.attachments[0]).not.toHaveProperty("storageKey");
    expect(message.attachments[0]).not.toHaveProperty("uploadedById");
  });

  it("orders two files by position", () => {
    const message = toMessage(
      row([file("file-2", 1, "application/pdf"), file("file-1", 0)]),
      "CHAT",
    );
    expect(message.attachments.map((item) => item.id)).toEqual(["file-1", "file-2"]);
  });
});

describe("toMessage replyTo preview", () => {
  const row = (parentBody: string, mentions: unknown[] = []) =>
    ({
      id: "m2",
      roomId: "r1",
      parentId: "m1",
      title: "",
      body: "re",
      sequence: 2,
      lastActivityAt: new Date("2026-01-02T00:00:00.000Z"),
      createdAt: new Date("2026-01-02T00:00:00.000Z"),
      updatedAt: new Date("2026-01-02T00:00:00.000Z"),
      editedAt: null,
      kind: "USER",
      systemEvent: null,
      author: { id: "a", email: "a@example.com", name: "A", avatarUpdatedAt: null },
      parent: {
        id: "m1",
        body: parentBody,
        author: { id: "b", email: "b@example.com", name: "B", avatarUpdatedAt: null },
        mentions,
      },
      mentions: [],
      attachments: [],
    }) as never;

  it("shows the parsed text with mention labels instead of raw markdown", () => {
    const bob = { id: "bob", email: "bob@example.com", name: "Bob", avatarUpdatedAt: null };
    const message = toMessage(
      row("**bak** <mention:bob> `x`", [{ kind: "USER", userId: "bob", user: bob }]),
      "CHAT",
    );
    expect(message.replyTo?.bodyPreview).toBe("bak @Bob x");
  });

  it("falls back to the id when the parent has no mention rows", () => {
    expect(toMessage(row("hi <mention:bob>"), "CHAT").replyTo?.bodyPreview).toBe("hi @bob");
  });
});

describe("toMessage embeds", () => {
  const at = new Date("2026-01-02T00:00:00.000Z");
  const poll = { id: "cm3x", pluginId: "poll-plugin", kind: "poll", ref: "p_81" };

  const row = (body: string, parentBody: string | null = null) =>
    ({
      id: "m2",
      roomId: "r1",
      parentId: parentBody === null ? null : "m1",
      title: "",
      body,
      sequence: 2,
      lastActivityAt: at,
      createdAt: at,
      updatedAt: at,
      editedAt: null,
      kind: "USER",
      systemEvent: null,
      author: { id: "a", email: "a@example.com", name: "A", avatarUpdatedAt: null },
      parent:
        parentBody === null
          ? null
          : {
              id: "m1",
              body: parentBody,
              author: { id: "b", email: "b@example.com", name: "B", avatarUpdatedAt: null },
              mentions: [],
            },
      mentions: [],
      attachments: [],
    }) as never;

  it("gives a member message with no card an empty list", () => {
    const message = toMessage(row("hello"), "CHAT");
    expect(message.embeds).toEqual([]);
    expect(messageSchema.safeParse(message).success).toBe(true);
  });

  it("maps the embeds loaded for the message", () => {
    const message = toMessage(row("Lunch? <plugin:cm3x>"), "CHAT", new Map([["m2", [poll]]]));
    expect(message.embeds).toEqual([poll]);
    expect(messageSchema.safeParse(message).success).toBe(true);
  });

  it("does not leak another message's embeds", () => {
    const message = toMessage(row("hello"), "CHAT", new Map([["m9", [poll]]]));
    expect(message.embeds).toEqual([]);
  });

  it("shows a quoted card as its kind in the reply preview", () => {
    const embeds = new Map([["m1", [poll]]]);
    const message = toMessage(row("re", "Lunch? <plugin:cm3x>"), "CHAT", embeds);
    expect(message.replyTo?.bodyPreview).toBe("Lunch? [poll]");
    expect(toMessage(row("re", "Lunch? <plugin:cm3x>"), "CHAT").replyTo?.bodyPreview).toBe(
      "Lunch? [plugin]",
    );
  });
});

describe("toMessage call summary", () => {
  const createdAt = new Date("2026-01-02T00:00:00.000Z");
  const endedAt = new Date("2026-01-02T00:00:30.000Z");
  const call = {
    id: "call-1",
    outcome: "MISSED" as const,
    callerId: "user-a",
    answeredAt: null,
    endedAt,
  };

  function row(overrides: Partial<Parameters<typeof toMessage>[0]> = {}) {
    return {
      id: "msg-1",
      roomId: "room-1",
      parentId: null,
      title: null,
      body: "",
      sequence: 1,
      lastActivityAt: createdAt,
      createdAt,
      updatedAt: createdAt,
      editedAt: null,
      kind: "SYSTEM" as const,
      systemEvent: "CALL" as const,
      author: { id: "user-a", email: "a@example.com", name: "Ada", avatarUpdatedAt: null },
      ...overrides,
    };
  }

  it("maps the ended call without any other call column", () => {
    const stored = { ...call, roomId: "room-1", liveRoomId: null };

    const message = toMessage(row({ call: stored }), "PRIVATE");

    expect(message.call).toEqual({
      id: "call-1",
      outcome: "MISSED",
      callerId: "user-a",
      answeredAt: null,
      endedAt: endedAt.toISOString(),
    });
    expect(messageSchema.safeParse(message).success).toBe(true);
  });

  it("is null for a user message and a group event", () => {
    const user = toMessage(
      row({ kind: "USER", systemEvent: null, body: "bak", call: null }),
      "PRIVATE",
    );
    const group = toMessage(row({ systemEvent: "GROUP_CREATED", call: null }), "GROUP");

    expect(user.call).toBeNull();
    expect(group.call).toBeNull();
  });

  it("is null when the call of a CALL message was deleted", () => {
    const message = toMessage(row({ call: null }), "PRIVATE");

    expect(message.call).toBeNull();
    expect(messageSchema.safeParse(message).success).toBe(true);
  });
});
