import {
  adminUserSchema,
  defaultNotificationPreferences,
  mentionCandidatesSchema,
  messageMentionViewSchema,
  muteRoomSchema,
  notificationPreferencesSchema,
  projectMemberSchema,
  publicUserSchema,
  realtimeEventSchema,
  roomMuteUpdatedEventSchema,
  roomUnreadUpdatedEventSchema,
  searchPersonItemSchema,
  updatePreferencesSchema,
} from "@app/contracts";

const selfUser = {
  id: "user-1",
  email: "ada@example.com",
  name: "Ada",
  role: "USER" as const,
  preferences: defaultNotificationPreferences,
};

describe("notification preference contracts", () => {
  it("accepts defaults and a two-id patch", () => {
    expect(notificationPreferencesSchema.parse(defaultNotificationPreferences)).toEqual(
      defaultNotificationPreferences,
    );
    expect(
      updatePreferencesSchema.parse({
        notificationSoundId: "bounce",
        mentionSoundId: "glass",
      }),
    ).toEqual({
      notificationSoundId: "bounce",
      mentionSoundId: "glass",
    });
    expect(publicUserSchema.parse(selfUser).preferences).toEqual(defaultNotificationPreferences);
  });

  it("rejects an empty body, unknown fields, unknown mode, and unknown sound id", () => {
    expect(updatePreferencesSchema.safeParse({}).success).toBe(false);
    expect(updatePreferencesSchema.safeParse({ name: "Ada" }).success).toBe(false);
    expect(updatePreferencesSchema.safeParse({ notificationSound: "LOUD" }).success).toBe(false);
    expect(updatePreferencesSchema.safeParse({ notificationSoundId: "not-a-sound" }).success).toBe(
      false,
    );
  });

  it("rejects preferences on admin, member, search, and mention shapes", () => {
    const preferences = { preferences: defaultNotificationPreferences };
    expect(
      adminUserSchema.safeParse({
        id: "user-1",
        email: "ada@example.com",
        name: "Ada",
        role: "USER",
        emailVerified: true,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        ...preferences,
      }).success,
    ).toBe(false);
    expect(
      projectMemberSchema.safeParse({
        userId: "user-1",
        email: "ada@example.com",
        name: "Ada",
        role: "MEMBER",
        ...preferences,
      }).success,
    ).toBe(false);
    expect(
      searchPersonItemSchema.safeParse({
        id: "user-1",
        email: "ada@example.com",
        name: "Ada",
        avatarUpdatedAt: null,
        privateRoomId: null,
        ...preferences,
      }).success,
    ).toBe(false);
    expect(
      mentionCandidatesSchema.safeParse({
        everyone: true,
        users: [
          {
            id: "user-1",
            email: "ada@example.com",
            name: "Ada",
            avatarUpdatedAt: null,
            ...preferences,
          },
        ],
      }).success,
    ).toBe(false);
    expect(
      messageMentionViewSchema.safeParse({
        userId: "user-1",
        label: "Ada",
        email: "ada@example.com",
        name: "Ada",
        avatarUpdatedAt: null,
        ...preferences,
      }).success,
    ).toBe(false);
  });

  it("requires mentioned and accepts a mute event with null mutedAt", () => {
    expect(
      roomUnreadUpdatedEventSchema.safeParse({
        type: "room.unread.updated",
        roomId: "room-1",
        unreadCount: 1,
        lastMessageSequence: 2,
      }).success,
    ).toBe(false);
    expect(
      realtimeEventSchema.safeParse({
        type: "room.unread.updated",
        roomId: "room-1",
        unreadCount: 1,
        lastMessageSequence: 2,
        mentioned: false,
      }).success,
    ).toBe(true);
    expect(
      roomMuteUpdatedEventSchema.parse({
        type: "room.mute.updated",
        roomId: "room-1",
        mutedAt: null,
      }).mutedAt,
    ).toBeNull();
    expect(muteRoomSchema.safeParse({ muted: true, hidden: true }).success).toBe(false);
    expect(muteRoomSchema.parse({ muted: false })).toEqual({ muted: false });
  });
});
