import { messageSchema } from "@abinest/contracts";

import { type Prisma } from "../../src/generated/prisma/client";
import { writeSystemMessage } from "../../src/rooms/room-system-messages";

const at = new Date("2026-05-01T00:00:00.000Z");
const ada = { id: "user-a", email: "ada@example.com", name: "Ada", avatarUpdatedAt: null };
const cem = { id: "user-c", email: "cem@example.com", name: "Cem", avatarUpdatedAt: at };

const endedCall = {
  id: "call-1",
  outcome: "COMPLETED",
  callerId: "user-a",
  answeredAt: at,
  endedAt: new Date("2026-05-01T00:04:12.000Z"),
};

function txWith(sequence: number) {
  const tx = {
    room: { update: jest.fn().mockResolvedValue({ lastMessageSequence: sequence }) },
    message: {
      create: jest.fn().mockImplementation(({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: "msg-1",
          parentId: null,
          updatedAt: at,
          editedAt: null,
          ...data,
          author: ada,
          subjectUser: data.subjectUserId ? cem : null,
          call: data.callId ? endedCall : null,
        }),
      ),
    },
  };
  return tx;
}

describe("writeSystemMessage", () => {
  it("takes the next room sequence and stores a SYSTEM row", async () => {
    const tx = txWith(7);

    const message = await writeSystemMessage(tx as unknown as Prisma.TransactionClient, {
      roomId: "group-1",
      roomKind: "GROUP",
      authorId: "user-a",
      event: "PARTICIPANT_ADDED",
      subjectUserId: "user-c",
    });

    expect(tx.room.update).toHaveBeenCalledWith({
      where: { id: "group-1" },
      data: { lastMessageSequence: { increment: 1 } },
      select: { lastMessageSequence: true },
    });
    expect(tx.message.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          kind: "SYSTEM",
          systemEvent: "PARTICIPANT_ADDED",
          subjectUserId: "user-c",
          callId: null,
          title: null,
          body: "",
          sequence: 7,
        }) as unknown,
      }),
    );
    expect(messageSchema.parse(message)).toMatchObject({
      kind: "SYSTEM",
      systemEvent: "PARTICIPANT_ADDED",
      sequence: 7,
      author: { id: "user-a" },
      subject: { id: "user-c", avatarUpdatedAt: at.toISOString() },
      call: null,
      mentions: [],
      attachments: [],
      embeds: [],
    });
  });

  it("links a CALL message to its call and returns the summary", async () => {
    const tx = txWith(4);

    const message = await writeSystemMessage(tx as unknown as Prisma.TransactionClient, {
      roomId: "private-1",
      roomKind: "PRIVATE",
      authorId: "user-a",
      event: "CALL",
      callId: "call-1",
    });

    expect(tx.message.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          systemEvent: "CALL",
          callId: "call-1",
          subjectUserId: null,
          body: "",
        }) as unknown,
      }),
    );
    expect(messageSchema.parse(message)).toMatchObject({
      systemEvent: "CALL",
      subject: null,
      call: {
        id: "call-1",
        outcome: "COMPLETED",
        callerId: "user-a",
        answeredAt: at.toISOString(),
        endedAt: "2026-05-01T00:04:12.000Z",
      },
    });
  });

  it("keeps the new name in the body of a rename", async () => {
    const tx = txWith(3);

    const message = await writeSystemMessage(tx as unknown as Prisma.TransactionClient, {
      roomId: "group-1",
      roomKind: "GROUP",
      authorId: "user-a",
      event: "GROUP_RENAMED",
      body: "Release",
    });

    expect(message.body).toBe("Release");
    expect(message.subject).toBeNull();
  });
});
