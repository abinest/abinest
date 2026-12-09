import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { defaultStatusForCode, ErrorCode } from "../../src/errors/error-code";

describe("defaultStatusForCode", () => {
  it("maps the password policy codes", () => {
    assert.equal(defaultStatusForCode(ErrorCode.AUTH_PASSWORD_EXPIRED), 403);
    assert.equal(defaultStatusForCode(ErrorCode.PASSWORD_POLICY_VIOLATION), 422);
  });

  it("maps the email verification codes", () => {
    assert.equal(defaultStatusForCode(ErrorCode.EMAIL_NOT_VERIFIED), 403);
    assert.equal(defaultStatusForCode(ErrorCode.EMAIL_CODE_INVALID), 422);
    assert.equal(defaultStatusForCode(ErrorCode.EMAIL_VERIFICATION_NOT_REQUIRED), 409);
  });

  it("maps plugin registry codes to their statuses", () => {
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_NOT_IN_REGISTRY), 404);
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_ALREADY_INSTALLED), 409);
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_INCOMPATIBLE), 422);
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_DOWNLOAD_FAILED), 502);
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_ARCHIVE_INVALID), 502);
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_REGISTRY_UNAVAILABLE), 503);
  });

  it("maps plugin lifecycle codes to their statuses", () => {
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_NOT_MANAGED), 409);
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_BUSY), 409);
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_UP_TO_DATE), 409);
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_UPDATE_FAILED), 500);
  });

  it("maps an unavailable plugin room type to 409", () => {
    assert.equal(ErrorCode.PLUGIN_ROOM_TYPE_UNAVAILABLE, "PLUGIN_ROOM_TYPE_UNAVAILABLE");
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_ROOM_TYPE_UNAVAILABLE), 409);
  });

  it("maps a plugin rejection to 400 by default", () => {
    assert.equal(defaultStatusForCode(ErrorCode.PLUGIN_REJECTED), 400);
  });

  it("maps call codes to their statuses", () => {
    assert.equal(defaultStatusForCode(ErrorCode.CALL_NOT_FOUND), 404);
    assert.equal(defaultStatusForCode(ErrorCode.CALLS_DISABLED), 409);
    assert.equal(defaultStatusForCode(ErrorCode.CALL_IN_PROGRESS), 409);
    assert.equal(defaultStatusForCode(ErrorCode.CALL_BUSY), 409);
    assert.equal(defaultStatusForCode(ErrorCode.CALL_NOT_RINGING), 409);
    assert.equal(defaultStatusForCode(ErrorCode.CALL_NOT_JOINED), 409);
    assert.equal(defaultStatusForCode(ErrorCode.CALL_ENDED), 409);
  });

  it("maps access rule codes to their statuses", () => {
    assert.equal(defaultStatusForCode(ErrorCode.REGISTRATION_CLOSED), 403);
    assert.equal(defaultStatusForCode(ErrorCode.REGISTRATION_INVITE_REQUIRED), 403);
    assert.equal(defaultStatusForCode(ErrorCode.EMAIL_DOMAIN_NOT_ALLOWED), 422);
    assert.equal(defaultStatusForCode(ErrorCode.PROJECT_CREATION_RESTRICTED), 403);
    assert.equal(defaultStatusForCode(ErrorCode.JOIN_LINK_DURATION_NOT_ALLOWED), 422);
  });

  it("maps upload limit codes to 422", () => {
    assert.equal(defaultStatusForCode(ErrorCode.FILE_TOO_LARGE), 422);
    assert.equal(defaultStatusForCode(ErrorCode.FILE_TYPE_NOT_ALLOWED), 422);
    assert.equal(defaultStatusForCode(ErrorCode.TOO_MANY_ATTACHMENTS), 422);
  });

  it("maps message token codes to 422", () => {
    assert.equal(defaultStatusForCode(ErrorCode.MENTION_INVALID), 422);
    assert.equal(defaultStatusForCode(ErrorCode.COMMAND_INVALID), 422);
    assert.equal(defaultStatusForCode(ErrorCode.EMBED_INVALID), 422);
  });

  it("maps mail and settings configuration codes to 422", () => {
    assert.equal(defaultStatusForCode(ErrorCode.MAIL_DISABLED), 422);
    assert.equal(defaultStatusForCode(ErrorCode.SETTINGS_SECRET_KEY_MISSING), 422);
  });

  it("maps a missing plugin embed to 404", () => {
    assert.equal(defaultStatusForCode(ErrorCode.EMBED_NOT_FOUND), 404);
  });

  it("maps a missing room participant to 404", () => {
    assert.equal(defaultStatusForCode(ErrorCode.ROOM_PARTICIPANT_NOT_FOUND), 404);
  });

  it("maps departure codes to 409", () => {
    assert.equal(defaultStatusForCode(ErrorCode.ROOM_LEFT), 409);
    assert.equal(defaultStatusForCode(ErrorCode.ROOM_NOT_LEFT), 409);
  });

  it("has no room role codes", () => {
    assert.equal("ROOM_LAST_OWNER" in ErrorCode, false);
    assert.equal("ROOM_INSUFFICIENT_ROLE" in ErrorCode, false);
  });
});
