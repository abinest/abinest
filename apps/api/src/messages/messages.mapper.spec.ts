import { messageMentionViewSchema } from "@app/contracts";

import { toMessageMentions } from "./messages.mapper";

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
