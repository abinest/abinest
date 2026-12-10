import { describe, expect, it } from "vitest";

import type { PublicUser } from "@abinest/contracts";

import { pluginAvatarUrl, toPanelUser } from "@/lib/panel-plugin-user";

const ada: PublicUser = {
  id: "u1",
  email: "ada@example.com",
  name: "Ada",
  avatarUpdatedAt: null,
  role: "USER",
};

describe("toPanelUser", () => {
  it("maps a regular user to a new object on every call", () => {
    expect(toPanelUser(ada)).toStrictEqual(ada);
    expect(toPanelUser(ada)).not.toBe(ada);
    expect(toPanelUser(ada)).not.toBe(toPanelUser(ada));
  });

  it("keeps the admin role", () => {
    expect(toPanelUser({ ...ada, role: "ADMIN" })?.role).toBe("ADMIN");
  });

  it("turns a Date avatar timestamp into an ISO string", () => {
    const user = toPanelUser({ ...ada, avatarUpdatedAt: new Date("2026-12-01T10:00:00Z") });
    expect(user?.avatarUpdatedAt).toBe("2026-12-01T10:00:00.000Z");
  });

  it("uses null for a missing name and avatar", () => {
    const user = toPanelUser({ id: "u1", email: "ada@example.com", role: "USER" });
    expect(user?.name).toBeNull();
    expect(user?.avatarUpdatedAt).toBeNull();
  });

  it("leaves every other field out", () => {
    const user = toPanelUser({
      ...ada,
      emailVerified: true,
      emailVerificationPending: false,
      availability: "AWAY",
      passwordExpiresAt: "2027-01-01T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    expect(Object.keys(user ?? {})).toStrictEqual([
      "id",
      "email",
      "name",
      "avatarUpdatedAt",
      "role",
    ]);
  });

  it("returns null without a user", () => {
    expect(toPanelUser(null)).toBeNull();
  });
});

describe("pluginAvatarUrl", () => {
  const at = (avatarUpdatedAt: string | null) =>
    pluginAvatarUrl({ id: "u1", avatarUpdatedAt }, "sm");

  it("returns null for a user without an avatar", () => {
    expect(at(null)).toBeNull();
  });

  it("builds the per-user avatar URL", () => {
    expect(at("2026-12-01T10:00:00.000Z")).toBe(
      "/api/v1/users/u1/avatar?size=sm&v=2026-12-01T10%3A00%3A00.000Z",
    );
  });

  it("changes the URL when the avatar is replaced", () => {
    expect(at("2026-12-02T10:00:00.000Z")).not.toBe(at("2026-12-01T10:00:00.000Z"));
  });
});
