import {
  APPEARANCE_PREFERENCE_KEYS,
  NOTIFICATION_PREFERENCE_KEYS,
  adminUserSchema,
  defaultUserPreferences,
  mentionCandidatesSchema,
  messageMentionViewSchema,
  muteRoomSchema,
  projectMemberSchema,
  publicUserSchema,
  realtimeEventSchema,
  roomMuteUpdatedEventSchema,
  roomUnreadUpdatedEventSchema,
  searchPersonItemSchema,
  updatePreferencesSchema,
  userPreferencesSchema,
} from "@abinest/contracts";

const selfUser = {
  id: "user-1",
  email: "ada@example.com",
  name: "Ada",
  role: "USER" as const,
};

describe("preference contracts", () => {
  it("accepts the key document and a two-key patch", () => {
    expect(userPreferencesSchema.parse(defaultUserPreferences)).toEqual(defaultUserPreferences);
    expect(
      updatePreferencesSchema.parse({
        [NOTIFICATION_PREFERENCE_KEYS.soundId]: "bounce",
        [NOTIFICATION_PREFERENCE_KEYS.mentionSoundId]: "glass",
      }),
    ).toEqual({
      [NOTIFICATION_PREFERENCE_KEYS.soundId]: "bounce",
      [NOTIFICATION_PREFERENCE_KEYS.mentionSoundId]: "glass",
    });
    expect(publicUserSchema.parse(selfUser)).not.toHaveProperty("preferences");
  });

  it("rejects an empty body, unknown fields, the old bag names, and unknown values", () => {
    expect(updatePreferencesSchema.safeParse({}).success).toBe(false);
    expect(updatePreferencesSchema.safeParse({ name: "Ada" }).success).toBe(false);
    expect(updatePreferencesSchema.safeParse({ notificationSound: "ALL" }).success).toBe(false);
    expect(
      updatePreferencesSchema.safeParse({
        [NOTIFICATION_PREFERENCE_KEYS.soundMode]: "LOUD",
      }).success,
    ).toBe(false);
    expect(
      updatePreferencesSchema.safeParse({
        [NOTIFICATION_PREFERENCE_KEYS.soundId]: "not-a-sound",
      }).success,
    ).toBe(false);
    expect(
      updatePreferencesSchema.safeParse({
        [APPEARANCE_PREFERENCE_KEYS.theme]: "blue",
      }).success,
    ).toBe(false);
    expect(
      updatePreferencesSchema.safeParse({
        [APPEARANCE_PREFERENCE_KEYS.locale]: "de",
      }).success,
    ).toBe(false);
    expect(
      updatePreferencesSchema.parse({
        [APPEARANCE_PREFERENCE_KEYS.theme]: "dark",
        [APPEARANCE_PREFERENCE_KEYS.locale]: "tr",
      }),
    ).toEqual({
      [APPEARANCE_PREFERENCE_KEYS.theme]: "dark",
      [APPEARANCE_PREFERENCE_KEYS.locale]: "tr",
    });
  });

  it("rejects preferences on admin, member, search, and mention shapes", () => {
    const preferences = { preferences: defaultUserPreferences };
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
