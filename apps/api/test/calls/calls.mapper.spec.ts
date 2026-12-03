import { callViewSchema } from "@abinest/contracts";

import { type CallViewRow, toCallView } from "../../src/calls/calls.mapper";

const at = new Date("2026-05-01T00:00:00.000Z");

function participant(userId: string, state: "JOINED" | "RINGING") {
  return {
    id: `p-${userId}`,
    callId: "c1",
    userId,
    state,
    liveUserId: state === "JOINED" ? userId : null,
    joinedAt: state === "JOINED" ? at : null,
    leftAt: null,
    createdAt: at,
    updatedAt: at,
    user: {
      id: userId,
      email: `${userId}@example.com`,
      name: null,
      avatarUpdatedAt: state === "JOINED" ? at : null,
      availability: "INVISIBLE",
      passwordHash: "secret",
    },
  };
}

const row: CallViewRow = {
  id: "c1",
  roomId: "r1",
  callerId: "zed",
  status: "RINGING",
  outcome: null,
  liveRoomId: "r1",
  ringExpiresAt: new Date("2026-05-01T00:00:30.000Z"),
  answeredAt: null,
  endedAt: null,
  createdAt: at,
  updatedAt: new Date("2026-05-01T00:00:05.000Z"),
  room: { kind: "PRIVATE" },
  participants: [participant("ada", "RINGING"), participant("zed", "JOINED")],
};

describe("toCallView", () => {
  it("produces a contract call view with ISO timestamps", () => {
    const view = toCallView(row);

    expect(callViewSchema.parse(view)).toEqual(view);
    expect(view).toMatchObject({
      id: "c1",
      roomId: "r1",
      roomKind: "PRIVATE",
      status: "RINGING",
      outcome: null,
      callerId: "zed",
      ringExpiresAt: "2026-05-01T00:00:30.000Z",
      answeredAt: null,
      createdAt: at.toISOString(),
      updatedAt: "2026-05-01T00:00:05.000Z",
    });
  });

  it("reports a group room's kind", () => {
    expect(toCallView({ ...row, room: { kind: "GROUP" } }).roomKind).toBe("GROUP");
  });

  it("lists the caller first", () => {
    expect(toCallView(row).participants.map((item) => item.user.id)).toEqual(["zed", "ada"]);
  });

  it("exposes only public user fields, with no presence or internal columns", () => {
    const view = toCallView(row);

    for (const item of view.participants) {
      expect(Object.keys(item).sort()).toEqual(["joinedAt", "leftAt", "state", "user"]);
      expect(Object.keys(item.user).sort()).toEqual(["avatarUpdatedAt", "email", "id", "name"]);
    }
    expect(view).not.toHaveProperty("liveRoomId");
    expect(JSON.stringify(view)).not.toMatch(/INVISIBLE|secret|liveUserId/);
  });
});
