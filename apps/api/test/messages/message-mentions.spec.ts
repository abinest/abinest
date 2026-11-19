import { ErrorCode, serializeInlineToken } from "@abinest/contracts";

import { AppException } from "../../src/common/errors/app.exception";
import { buildMentionRows } from "../../src/messages/message-mentions";

const mention = (id: string): string => serializeInlineToken("mention", id);
const everyone = "<mention:everyone>";

describe("buildMentionRows", () => {
  const participants = new Set(["user-a", "user-b", "user-c"]);
  const authorId = "user-a";

  it("indexes a valid USER mention", () => {
    const body = `hello ${mention("user-b")}`;
    expect(buildMentionRows(body, participants, authorId)).toEqual([
      { kind: "USER", userId: "user-b" },
    ]);
  });

  it("collapses duplicate user tokens", () => {
    const token = mention("user-b");
    const body = `${token} and again ${token}`;
    expect(buildMentionRows(body, participants, authorId)).toEqual([
      { kind: "USER", userId: "user-b" },
    ]);
  });

  it("indexes a single EVERYONE row", () => {
    const body = `ping ${everyone} and again ${everyone}`;
    expect(buildMentionRows(body, participants, authorId)).toEqual([
      { kind: "EVERYONE", userId: null },
    ]);
  });

  it("combines USER and EVERYONE", () => {
    const body = `${mention("user-b")} ${everyone}`;
    expect(buildMentionRows(body, participants, authorId)).toEqual([
      { kind: "USER", userId: "user-b" },
      { kind: "EVERYONE", userId: null },
    ]);
  });

  it("rejects a non-participant", () => {
    const body = mention("user-z");
    try {
      buildMentionRows(body, participants, authorId);
      fail("expected AppException");
    } catch (error) {
      expect(error).toBeInstanceOf(AppException);
      expect((error as AppException).code).toBe(ErrorCode.MENTION_INVALID);
    }
  });

  it("rejects self mention", () => {
    const body = mention("user-a");
    try {
      buildMentionRows(body, participants, authorId);
      fail("expected AppException");
    } catch (error) {
      expect(error).toBeInstanceOf(AppException);
      expect((error as AppException).code).toBe(ErrorCode.MENTION_INVALID);
    }
  });

  it("treats literal @everyone and the legacy user form as plain text", () => {
    expect(buildMentionRows("@everyone @<user:user-z>", participants, authorId)).toEqual([]);
  });

  it("ignores mention-shaped text in code", () => {
    const body = `\`${mention("user-z")}\` and \`${everyone}\``;
    expect(buildMentionRows(body, participants, authorId)).toEqual([]);
  });

  it("returns no rows when body has no mentions", () => {
    expect(buildMentionRows("plain text", participants, authorId)).toEqual([]);
  });
});
