import { ErrorCode, serializeUserMention } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { buildMentionRows } from "../../src/messages/message-mentions";

describe("buildMentionRows", () => {
  const participants = new Set(["user-a", "user-b", "user-c"]);
  const authorId = "user-a";

  it("indexes a valid USER mention", () => {
    const body = `hello ${serializeUserMention("user-b")}`;
    expect(buildMentionRows(body, participants, authorId)).toEqual([
      { kind: "USER", userId: "user-b" },
    ]);
  });

  it("collapses duplicate user tokens", () => {
    const token = serializeUserMention("user-b");
    const body = `${token} and again ${token}`;
    expect(buildMentionRows(body, participants, authorId)).toEqual([
      { kind: "USER", userId: "user-b" },
    ]);
  });

  it("indexes a single EVERYONE row", () => {
    const body = "ping @everyone and again @everyone";
    expect(buildMentionRows(body, participants, authorId)).toEqual([
      { kind: "EVERYONE", userId: null },
    ]);
  });

  it("combines USER and EVERYONE", () => {
    const body = `${serializeUserMention("user-b")} @everyone`;
    expect(buildMentionRows(body, participants, authorId)).toEqual([
      { kind: "USER", userId: "user-b" },
      { kind: "EVERYONE", userId: null },
    ]);
  });

  it("rejects a non-participant", () => {
    const body = serializeUserMention("user-z");
    try {
      buildMentionRows(body, participants, authorId);
      fail("expected AppException");
    } catch (error) {
      expect(error).toBeInstanceOf(AppException);
      expect((error as AppException).code).toBe(ErrorCode.MENTION_INVALID);
    }
  });

  it("rejects self mention", () => {
    const body = serializeUserMention("user-a");
    try {
      buildMentionRows(body, participants, authorId);
      fail("expected AppException");
    } catch (error) {
      expect(error).toBeInstanceOf(AppException);
      expect((error as AppException).code).toBe(ErrorCode.MENTION_INVALID);
    }
  });

  it("returns no rows when body has no mentions", () => {
    expect(buildMentionRows("plain text", participants, authorId)).toEqual([]);
  });
});
