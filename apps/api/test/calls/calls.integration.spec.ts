import { resolve } from "node:path";

import {
  callMissedNotificationDataSchema,
  type CallView,
  callViewSchema,
  ErrorCode,
  messageSchema,
  notifyInputSchema,
  startCallResponseSchema,
} from "@abinest/contracts";
import { type INestApplication } from "@nestjs/common";
import { config as loadEnv } from "dotenv";
import { TokenVerifier } from "livekit-server-sdk";

import { CallSweeperService, MEDIA_ROOM_GRACE_MS } from "../../src/calls/call-sweeper.service";
import { CallsService } from "../../src/calls/calls.service";
import { type LiveKitClient, LiveKitServerClient } from "../../src/calls/livekit.client";
import { type AppConfigService } from "../../src/config/app-config.service";
import { type CallParticipantState, type CallStatus } from "../../src/generated/prisma/client";
import { MessageFilesService } from "../../src/messages/message-files.service";
import { type NotificationService } from "../../src/notification/notification.service";
import { PrismaService } from "../../src/prisma/prisma.service";
import { type RealtimePublisher } from "../../src/realtime/realtime.publisher";
import { RoomsService } from "../../src/rooms/rooms.service";
import { type StorageService } from "../../src/storage/storage.types";
import { type SystemSettingsService } from "../../src/system-settings/system-settings.service";
import { fakeFilesSettings } from "../system-settings/files-settings.fake";

import { createWebhookApp } from "./calls-webhook.app";
import { participantLeft, postWebhook, roomFinished, signWebhook } from "./livekit-webhook.fixture";

loadEnv({ path: resolve(__dirname, "../../.env"), quiet: true });

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
const describeDb = databaseUrl.length > 0 ? describe : describe.skip;

describeDb("calls PostgreSQL flows", () => {
  jest.setTimeout(60_000);
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const liveKit = {
    url: "http://livekit:7880",
    apiKey: "integration-key",
    apiSecret: "s".repeat(32),
  };
  const config = { callsConfigured: true, databaseUrl, liveKit };
  const callsSetting = { enabled: true };
  const settings = { get: () => callsSetting } as unknown as SystemSettingsService;
  const roomIds: string[] = [];
  const userIds: string[] = [];

  const emitted: [string, unknown][] = [];
  const record =
    (name: string) =>
    (...args: unknown[]) => {
      emitted.push([name, args]);
    };
  const realtime = {
    emitCallUpdated: jest.fn(record("call.updated")),
    emitDirectoryChanged: jest.fn(record("directory.changed")),
    emitMessageCreated: jest.fn(record("message.created")),
    emitToUser: jest.fn(record("user")),
  } as unknown as RealtimePublisher;
  const notify = jest.fn();

  let prisma: PrismaService;
  let calls: CallsService;

  beforeAll(async () => {
    prisma = new PrismaService(config as unknown as AppConfigService);
    await prisma.$connect();
    const appConfig = config as unknown as AppConfigService;
    calls = new CallsService(
      prisma,
      appConfig,
      settings,
      new LiveKitServerClient(appConfig),
      realtime,
      { notify } as unknown as NotificationService,
    );
  });

  beforeEach(() => {
    emitted.length = 0;
    callsSetting.enabled = true;
    notify.mockReset().mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  async function user(name: string): Promise<string> {
    const row = await prisma.user.create({
      data: {
        email: `calls-it-${name}-${userIds.length}-${suffix}@example.test`,
        passwordHash: "integration-test",
        name,
      },
      select: { id: true },
    });
    userIds.push(row.id);
    return row.id;
  }

  async function privateRoom(...participantIds: string[]): Promise<string> {
    const room = await prisma.room.create({
      data: {
        name: "private",
        slug: `calls-it-${roomIds.length}-${suffix}`,
        kind: "PRIVATE",
        participants: { create: participantIds.map((userId) => ({ userId })) },
      },
      select: { id: true },
    });
    roomIds.push(room.id);
    return room.id;
  }

  async function groupRoom(activeIds: string[], formerIds: string[]): Promise<string> {
    const departure = { leftAt: new Date(), leftSequence: 0, nameAtLeave: "group" };
    const room = await prisma.room.create({
      data: {
        slug: `calls-it-${roomIds.length}-${suffix}`,
        kind: "GROUP",
        participants: {
          create: [
            ...activeIds.map((userId) => ({ userId })),
            ...formerIds.map((userId) => ({ userId, ...departure })),
          ],
        },
      },
      select: { id: true },
    });
    roomIds.push(room.id);
    return room.id;
  }

  async function storedCall(
    roomId: string,
    status: CallStatus,
    caller: { userId: string; state: CallParticipantState },
    callee: { userId: string; state: CallParticipantState },
  ): Promise<string> {
    const live = status !== "ENDED";
    const row = await prisma.call.create({
      data: {
        roomId,
        callerId: caller.userId,
        status,
        outcome: live ? null : "COMPLETED",
        liveRoomId: live ? roomId : null,
        ringExpiresAt: new Date(Date.now() + 30_000),
        participants: {
          create: [caller, callee].map(({ userId, state }) => ({
            userId,
            state,
            liveUserId: live && state === "JOINED" ? userId : null,
          })),
        },
      },
      select: { id: true },
    });
    return row.id;
  }

  function callsIn(...rooms: string[]) {
    return prisma.call.findMany({
      where: { roomId: { in: rooms } },
      include: { participants: true },
    });
  }

  function rejection(code: ErrorCode) {
    return expect.objectContaining({ code }) as Error;
  }

  /** Moves a ringing call's expiry into the past, standing in for 30 seconds of waiting. */
  async function expire(callId: string): Promise<void> {
    await prisma.call.update({
      where: { id: callId },
      data: { ringExpiresAt: new Date(Date.now() - 1) },
    });
  }

  describe("start", () => {
    it("creates a ringing call and connects only the caller", async () => {
      const [ada, bora] = await Promise.all(["ada", "bora"].map(user));
      const room = await privateRoom(ada!, bora!);

      const response = await calls.start(ada!, room);

      expect(startCallResponseSchema.safeParse(response).success).toBe(true);
      const { call, connection } = response;
      expect(call).toMatchObject({ roomId: room, status: "RINGING", callerId: ada });
      expect(Date.parse(call.ringExpiresAt) - Date.parse(call.createdAt)).toBe(30_000);
      expect(call.participants.map((item) => [item.user.id, item.state])).toEqual([
        [ada, "JOINED"],
        [bora, "RINGING"],
      ]);

      const claims = await new TokenVerifier(liveKit.apiKey, liveKit.apiSecret).verify(
        connection.token,
      );
      expect(claims.sub).toBe(ada);
      expect(claims.video?.room).toBe(`call_${call.id}`);

      const [stored] = await callsIn(room);
      expect(stored!.liveRoomId).toBe(room);
      expect(
        Object.fromEntries(stored!.participants.map((item) => [item.userId, item.liveUserId])),
      ).toEqual({ [ada!]: ada, [bora!]: null });
    });

    // The service never reads connections, so every case here is also an offline callee.
    it.each(["INVISIBLE", "DO_NOT_DISTURB", "BUSY", "AWAY"] as const)(
      "rings the same way for a %s callee who muted and hid the room and is on a call",
      async (availability) => {
        const [ada, plain, shy, other] = await Promise.all(
          ["ada2", "plain", "shy", "other"].map((name) => user(`${name}-${availability}`)),
        );
        const { call: baseline } = await calls.start(ada!, await privateRoom(ada!, plain!));
        await calls.hangUp(ada!, baseline.id);

        const room = await privateRoom(ada!, shy!);
        await prisma.user.update({ where: { id: shy }, data: { availability } });
        await prisma.roomParticipant.update({
          where: { roomId_userId: { roomId: room, userId: shy! } },
          data: { mutedAt: new Date(), hiddenAt: new Date() },
        });
        await calls.start(shy!, await privateRoom(shy!, other!));
        emitted.length = 0;

        const { call } = await calls.start(ada!, room);

        const shape = (view: CallView) => ({
          status: view.status,
          outcome: view.outcome,
          answeredAt: view.answeredAt,
          participants: view.participants.map((item) => ({
            state: item.state,
            userKeys: Object.keys(item.user).sort(),
          })),
        });
        expect(shape(call)).toEqual(shape({ ...baseline, status: "RINGING" }));
        expect(emitted).toEqual([["call.updated", [call, [ada, shy]]]]);
      },
    );

    it("rejects while calls are disabled", async () => {
      const [a, b] = await Promise.all(["off-a", "off-b"].map(user));
      const room = await privateRoom(a!, b!);
      config.callsConfigured = false;

      await expect(calls.start(a!, room)).rejects.toEqual(rejection(ErrorCode.CALLS_DISABLED));

      config.callsConfigured = true;
      expect(await callsIn(room)).toEqual([]);
    });

    it("rejects a room the caller cannot see", async () => {
      const [a, b, stranger] = await Promise.all(["see-a", "see-b", "see-c"].map(user));
      const room = await privateRoom(a!, b!);

      await expect(calls.start(stranger!, room)).rejects.toEqual(
        rejection(ErrorCode.ROOM_NOT_FOUND),
      );
      await expect(calls.start(a!, "missing-room")).rejects.toEqual(
        rejection(ErrorCode.ROOM_NOT_FOUND),
      );
      expect(await callsIn(room)).toEqual([]);
    });

    it("rejects a group room", async () => {
      const [a, b] = await Promise.all(["group-a", "group-b"].map(user));
      const room = await privateRoom(a!, b!);
      await prisma.room.update({ where: { id: room }, data: { kind: "GROUP" } });

      await expect(calls.start(a!, room)).rejects.toEqual(rejection(ErrorCode.ROOM_KIND_INVALID));
      expect(await callsIn(room)).toEqual([]);
    });

    it("rejects a private room whose other participant no longer exists", async () => {
      const a = await user("alone");
      const room = await privateRoom(a);

      await expect(calls.start(a, room)).rejects.toEqual(rejection(ErrorCode.USER_NOT_FOUND));
      expect(await callsIn(room)).toEqual([]);
    });

    it("rejects a room that already has a call, from either side", async () => {
      const [a, b] = await Promise.all(["live-a", "live-b"].map(user));
      const room = await privateRoom(a!, b!);
      await calls.start(a!, room);

      for (const caller of [a!, b!]) {
        await expect(calls.start(caller, room)).rejects.toEqual(
          rejection(ErrorCode.CALL_IN_PROGRESS),
        );
      }
      expect(await callsIn(room)).toHaveLength(1);
    });

    it("rejects a caller who is in another call and leaves no partial call", async () => {
      const [a, b, c] = await Promise.all(["busy-a", "busy-b", "busy-c"].map(user));
      await calls.start(a!, await privateRoom(a!, c!));
      const room = await privateRoom(a!, b!);

      await expect(calls.start(a!, room)).rejects.toEqual(rejection(ErrorCode.CALL_BUSY));

      expect(await callsIn(room)).toEqual([]);
      await expect(calls.start(b!, room)).resolves.toBeDefined();
    });

    it("frees the room once its call has ended", async () => {
      const [a, b] = await Promise.all(["free-a", "free-b"].map(user));
      const room = await privateRoom(a!, b!);
      await storedCall(room, "ENDED", { userId: a!, state: "LEFT" }, { userId: b!, state: "LEFT" });

      await expect(calls.start(a!, room)).resolves.toBeDefined();
    });

    it("commits one call when both sides start at the same moment", async () => {
      for (let round = 0; round < 5; round += 1) {
        const [a, b] = await Promise.all([`race-a${round}`, `race-b${round}`].map(user));
        const room = await privateRoom(a!, b!);

        const results = await Promise.allSettled([calls.start(a!, room), calls.start(b!, room)]);

        expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
        expect(results.find((result) => result.status === "rejected")).toMatchObject({
          reason: { code: ErrorCode.CALL_IN_PROGRESS },
        });
        const stored = await callsIn(room);
        expect(stored).toHaveLength(1);
        expect(stored[0]?.participants).toHaveLength(2);
      }
    });

    it("lets one caller win only one of two simultaneous calls", async () => {
      for (let round = 0; round < 5; round += 1) {
        const [a, b, c] = await Promise.all(
          [`two-a${round}`, `two-b${round}`, `two-c${round}`].map(user),
        );
        const rooms = [await privateRoom(a!, b!), await privateRoom(a!, c!)];

        const results = await Promise.allSettled(rooms.map((room) => calls.start(a!, room)));

        expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
        expect(results.find((result) => result.status === "rejected")).toMatchObject({
          reason: { code: ErrorCode.CALL_BUSY },
        });
        expect(await callsIn(...rooms)).toHaveLength(1);
      }
    });
  });

  async function ringing(prefix: string) {
    const [ada, bora] = await Promise.all([`${prefix}-ada`, `${prefix}-bora`].map(user));
    const room = await privateRoom(ada!, bora!);
    const { call } = await calls.start(ada!, room);
    return { ada: ada!, bora: bora!, room, callId: call.id };
  }

  async function activeBetween(userId: string, otherId: string): Promise<string> {
    const { call } = await calls.start(otherId, await privateRoom(userId, otherId));
    await calls.accept(userId, call.id, {});
    return call.id;
  }

  async function snapshot(callId: string) {
    const row = await prisma.call.findUniqueOrThrow({
      where: { id: callId },
      include: { participants: true },
    });
    return {
      status: row.status,
      outcome: row.outcome,
      liveRoomId: row.liveRoomId,
      participants: Object.fromEntries(
        row.participants.map((item) => [item.userId, [item.state, item.liveUserId]]),
      ),
    };
  }

  describe("accept", () => {
    it("activates the call and connects the callee", async () => {
      const { ada, bora, room, callId } = await ringing("acc");

      const response = await calls.accept(bora, callId, {});

      expect(startCallResponseSchema.safeParse(response).success).toBe(true);
      expect(response.call.status).toBe("ACTIVE");
      expect(response.call.answeredAt).not.toBeNull();
      const claims = await new TokenVerifier(liveKit.apiKey, liveKit.apiSecret).verify(
        response.connection.token,
      );
      expect(claims.sub).toBe(bora);
      expect(claims.video?.room).toBe(`call_${callId}`);
      expect(await snapshot(callId)).toEqual({
        status: "ACTIVE",
        outcome: null,
        liveRoomId: room,
        participants: { [ada]: ["JOINED", ada], [bora]: ["JOINED", bora] },
      });
    });

    it("gives only one of two simultaneous accepts a connection", async () => {
      for (let round = 0; round < 5; round += 1) {
        const { bora, callId } = await ringing(`twice${round}`);

        const results = await Promise.allSettled([
          calls.accept(bora, callId, {}),
          calls.accept(bora, callId, {}),
        ]);

        expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
        expect(results.find((result) => result.status === "rejected")).toMatchObject({
          reason: { code: ErrorCode.CALL_NOT_RINGING },
        });
        expect((await snapshot(callId)).status).toBe("ACTIVE");
      }
    });

    it("rejects an accept after the call was missed", async () => {
      const [ada, bora] = await Promise.all(["late-ada", "late-bora"].map(user));
      const callId = await storedCall(
        await privateRoom(ada!, bora!),
        "ENDED",
        { userId: ada!, state: "LEFT" },
        { userId: bora!, state: "MISSED" },
      );

      await expect(calls.accept(bora!, callId, {})).rejects.toEqual(
        rejection(ErrorCode.CALL_NOT_RINGING),
      );
    });

    it("rejects the caller accepting their own call", async () => {
      const { ada, callId } = await ringing("own");

      await expect(calls.accept(ada, callId, {})).rejects.toEqual(
        rejection(ErrorCode.CALL_NOT_RINGING),
      );
    });

    it("hides the call from a stranger like a missing one", async () => {
      const { callId } = await ringing("hid");
      const stranger = await user("hid-stranger");

      for (const id of [callId, "missing-call"]) {
        await expect(calls.accept(stranger, id, {})).rejects.toEqual(
          rejection(ErrorCode.CALL_NOT_FOUND),
        );
      }
      expect((await snapshot(callId)).status).toBe("RINGING");
    });

    it("rejects a busy callee without endActive and changes neither call", async () => {
      const { bora, callId } = await ringing("keep");
      const current = await activeBetween(bora, await user("keep-cem"));
      const before = [await snapshot(current), await snapshot(callId)];

      for (const input of [{}, { endActive: false }]) {
        await expect(calls.accept(bora, callId, input)).rejects.toEqual(
          rejection(ErrorCode.CALL_BUSY),
        );
      }

      expect([await snapshot(current), await snapshot(callId)]).toEqual(before);
    });

    it("ends the current call and accepts the new one with endActive", async () => {
      const { bora, callId } = await ringing("swap");
      const cem = await user("swap-cem");
      const current = await activeBetween(bora, cem);

      const response = await calls.accept(bora, callId, { endActive: true });

      expect(response.call.status).toBe("ACTIVE");
      expect(await snapshot(current)).toEqual({
        status: "ENDED",
        outcome: "COMPLETED",
        liveRoomId: null,
        participants: { [bora]: ["LEFT", null], [cem]: ["LEFT", null] },
      });
      expect((await snapshot(callId)).participants[bora]).toEqual(["JOINED", bora]);
    });

    it("cancels the callee's own unanswered call with endActive", async () => {
      const { bora, callId } = await ringing("out");
      const cem = await user("out-cem");
      const { call: outgoing } = await calls.start(bora, await privateRoom(bora, cem));

      await calls.accept(bora, callId, { endActive: true });

      expect(await snapshot(outgoing.id)).toMatchObject({
        status: "ENDED",
        outcome: "CANCELLED",
        participants: { [bora]: ["LEFT", null], [cem]: ["MISSED", null] },
      });
    });

    it("joins only one of two calls accepted at the same moment", async () => {
      for (let round = 0; round < 5; round += 1) {
        const first = await ringing(`pick${round}`);
        const cem = await user(`pick-cem${round}`);
        const { call: second } = await calls.start(cem, await privateRoom(first.bora, cem));

        const results = await Promise.allSettled(
          [first.callId, second.id].map((id) => calls.accept(first.bora, id, {})),
        );

        expect(results.map((result) => result.status).sort()).toEqual(["fulfilled", "rejected"]);
        expect(results.find((result) => result.status === "rejected")).toMatchObject({
          reason: { code: ErrorCode.CALL_BUSY },
        });
        const states = [await snapshot(first.callId), await snapshot(second.id)];
        expect(states.map((state) => state.status).sort()).toEqual(["ACTIVE", "RINGING"]);
      }
    });
  });

  describe("decline", () => {
    it("ends a ringing call as declined", async () => {
      const { ada, bora, callId } = await ringing("dec");

      const view = await calls.decline(bora, callId);

      expect(callViewSchema.safeParse(view).success).toBe(true);
      expect(view).toMatchObject({ status: "ENDED", outcome: "DECLINED" });
      expect(await snapshot(callId)).toEqual({
        status: "ENDED",
        outcome: "DECLINED",
        liveRoomId: null,
        participants: { [ada]: ["LEFT", null], [bora]: ["DECLINED", null] },
      });
    });

    it("rejects the caller, a second decline and a decline after accept", async () => {
      const first = await ringing("dec-twice");
      await expect(calls.decline(first.ada, first.callId)).rejects.toEqual(
        rejection(ErrorCode.CALL_NOT_RINGING),
      );
      await calls.decline(first.bora, first.callId);
      await expect(calls.decline(first.bora, first.callId)).rejects.toEqual(
        rejection(ErrorCode.CALL_NOT_RINGING),
      );

      const second = await ringing("dec-active");
      await calls.accept(second.bora, second.callId, {});
      await expect(calls.decline(second.bora, second.callId)).rejects.toEqual(
        rejection(ErrorCode.CALL_NOT_RINGING),
      );
      expect((await snapshot(second.callId)).status).toBe("ACTIVE");
    });
  });

  describe("hang up", () => {
    it("cancels a ringing call and marks the callee missed", async () => {
      const { ada, bora, callId } = await ringing("cancel");

      const view = await calls.hangUp(ada, callId);

      expect(view).toMatchObject({ status: "ENDED", outcome: "CANCELLED" });
      expect((await snapshot(callId)).participants).toEqual({
        [ada]: ["LEFT", null],
        [bora]: ["MISSED", null],
      });
    });

    it.each(["ada", "bora"] as const)("completes an active call when %s hangs up", async (side) => {
      const pair = await ringing(`complete-${side}`);
      await calls.accept(pair.bora, pair.callId, {});

      const view = await calls.hangUp(pair[side], pair.callId);

      expect(view).toMatchObject({ status: "ENDED", outcome: "COMPLETED" });
      expect(view.participants.map((item) => item.state)).toEqual(["LEFT", "LEFT"]);
      expect(view.participants.every((item) => item.leftAt !== null)).toBe(true);
      expect((await snapshot(pair.callId)).liveRoomId).toBeNull();
    });

    it("returns an ended call unchanged to any participant", async () => {
      const { ada, bora, callId } = await ringing("again");
      const ended = await calls.hangUp(ada, callId);
      const stored = await prisma.call.findUniqueOrThrow({ where: { id: callId } });

      await expect(calls.hangUp(ada, callId)).resolves.toEqual(ended);
      await expect(calls.hangUp(bora, callId)).resolves.toEqual(ended);

      await expect(prisma.call.findUniqueOrThrow({ where: { id: callId } })).resolves.toEqual(
        stored,
      );
    });

    it("rejects a participant who is still ringing", async () => {
      const { bora, callId } = await ringing("notjoined");

      await expect(calls.hangUp(bora, callId)).rejects.toEqual(
        rejection(ErrorCode.CALL_NOT_JOINED),
      );
      expect((await snapshot(callId)).status).toBe("RINGING");
    });

    it("hides the call from a stranger", async () => {
      const { callId } = await ringing("stranger");
      const stranger = await user("stranger-other");

      await expect(calls.hangUp(stranger, callId)).rejects.toEqual(
        rejection(ErrorCode.CALL_NOT_FOUND),
      );
      await expect(calls.decline(stranger, callId)).rejects.toEqual(
        rejection(ErrorCode.CALL_NOT_FOUND),
      );
    });

    it("never leaves a call live when the caller cancels as the callee accepts", async () => {
      for (let round = 0; round < 8; round += 1) {
        const { ada, bora, callId } = await ringing(`cross${round}`);

        const [accepted, hungUp] = await Promise.allSettled([
          calls.accept(bora, callId, {}),
          calls.hangUp(ada, callId),
        ]);

        expect(hungUp.status).toBe("fulfilled");
        const state = await snapshot(callId);
        expect(state.status).toBe("ENDED");
        expect(state.outcome).toBe(accepted.status === "fulfilled" ? "COMPLETED" : "CANCELLED");
        expect(Object.values(state.participants).map(([, live]) => live)).toEqual([null, null]);
      }
    });
  });

  describe("ending a call", () => {
    function callMessages(callId: string) {
      return prisma.message.findMany({ where: { callId } });
    }

    it("reveals a hidden first-time room with one unread call message", async () => {
      const [ada, bora] = await Promise.all(["hidden-ada", "hidden-bora"].map(user));
      const rooms = new RoomsService(
        prisma,
        realtime,
        new MessageFilesService(prisma, {} as StorageService, fakeFilesSettings()),
      );
      const room = (await rooms.openPrivate(ada!, bora!)).id;
      roomIds.push(room);
      const visibleToBora = async () =>
        (await rooms.directory(bora!, { includeHidden: false })).directRooms.find(
          (item) => item.id === room,
        );
      expect(await visibleToBora()).toBeUndefined();

      const { call } = await calls.start(ada!, room);
      expect(await visibleToBora()).toBeUndefined();
      await calls.hangUp(ada!, call.id);

      expect(await visibleToBora()).toMatchObject({ unreadCount: 1, hiddenAt: null });
    });

    it("writes a CALL message authored by the caller", async () => {
      const { ada, bora, room, callId } = await ringing("message");
      await calls.accept(bora, callId, {});

      await calls.hangUp(bora, callId);

      const stored = await callMessages(callId);
      expect(stored).toHaveLength(1);
      expect(stored[0]).toMatchObject({
        roomId: room,
        authorId: ada,
        kind: "SYSTEM",
        systemEvent: "CALL",
        subjectUserId: null,
        body: "",
        sequence: 1,
      });
    });

    it("announces the directory, then the message, then the callee's unread count", async () => {
      const { ada, bora, room, callId } = await ringing("order");
      emitted.length = 0;

      await calls.hangUp(ada, callId);

      const order = emitted.map(([name]) => name);
      expect(order).toEqual(["call.updated", "directory.changed", "message.created", "user"]);
      const [directoryUserIds, directoryRoomId] = emitted[1]![1] as [string[], string];
      expect([...directoryUserIds].sort()).toEqual([ada, bora].sort());
      expect(directoryRoomId).toBe(room);
      const [event] = emitted[2]![1] as [{ message: unknown }];
      expect(messageSchema.parse(event.message)).toMatchObject({
        systemEvent: "CALL",
        call: { id: callId, outcome: "CANCELLED", callerId: ada, answeredAt: null },
      });
      expect(emitted[3]![1]).toEqual([
        bora,
        expect.objectContaining({ type: "room.unread.updated", unreadCount: 1 }),
      ]);
    });

    it("writes exactly one message when both sides hang up at once", async () => {
      for (let round = 0; round < 5; round += 1) {
        const { ada, bora, callId } = await ringing(`once${round}`);
        await calls.accept(bora, callId, {});

        await Promise.all([calls.hangUp(ada, callId), calls.hangUp(bora, callId)]);
        await calls.hangUp(ada, callId);

        expect(await callMessages(callId)).toHaveLength(1);
      }
    });

    it("writes a message for both calls on end-and-accept", async () => {
      const { bora, callId } = await ringing("both");
      const current = await activeBetween(bora, await user("both-cem"));

      await calls.accept(bora, callId, { endActive: true });

      expect(await callMessages(current)).toHaveLength(1);
      expect(await callMessages(callId)).toHaveLength(0);
    });

    it("notifies the callee of a cancelled call", async () => {
      const { ada, bora, room, callId } = await ringing("note");

      await calls.hangUp(ada, callId);
      await calls.hangUp(ada, callId);

      expect(notify).toHaveBeenCalledTimes(1);
      const [input] = notify.mock.calls[0] as [unknown];
      const parsed = notifyInputSchema.parse(input);
      expect(parsed).toMatchObject({ userId: bora, type: "call.missed" });
      expect(callMissedNotificationDataSchema.parse(parsed.data)).toEqual({
        callId,
        roomId: room,
        callerId: ada,
        callerName: "note-ada",
        callerEmail: expect.stringContaining("note-ada") as string,
      });
    });

    it("notifies the callee of a missed call", async () => {
      const { bora, callId } = await ringing("missed");

      await expire(callId);
      await calls.timeout(callId);

      expect(notify).toHaveBeenCalledTimes(1);
      expect(notify).toHaveBeenCalledWith(
        expect.objectContaining({ userId: bora, type: "call.missed" }),
      );
    });

    it("creates no notification for a completed or declined call", async () => {
      const completed = await ringing("quiet-done");
      await calls.accept(completed.bora, completed.callId, {});
      await calls.hangUp(completed.ada, completed.callId);
      const declined = await ringing("quiet-declined");
      await calls.decline(declined.bora, declined.callId);

      expect(notify).not.toHaveBeenCalled();
    });

    it("still ends the call when the notification fails", async () => {
      const { ada, callId } = await ringing("note-fail");
      notify.mockRejectedValue(new Error("queue down"));

      await expect(calls.hangUp(ada, callId)).resolves.toMatchObject({ status: "ENDED" });
    });

    it("writes and announces nothing when an accept is rejected", async () => {
      const { bora, callId } = await ringing("silent");
      await activeBetween(bora, await user("silent-cem"));
      emitted.length = 0;

      await expect(calls.accept(bora, callId, {})).rejects.toEqual(rejection(ErrorCode.CALL_BUSY));

      expect(emitted).toEqual([]);
      expect(await callMessages(callId)).toHaveLength(0);
    });
  });

  describe("call.updated", () => {
    function updates(): CallView[] {
      return emitted
        .filter(([name]) => name === "call.updated")
        .map(([, args]) => (args as [CallView])[0]);
    }

    function summary(view: CallView) {
      return [view.id, view.status, view.participants.map((item) => item.state)];
    }

    it("is announced once per committed transition", async () => {
      const { ada, bora, callId } = await ringing("events");
      expect(updates().map(summary)).toEqual([[callId, "RINGING", ["JOINED", "RINGING"]]]);

      emitted.length = 0;
      await calls.accept(bora, callId, {});
      expect(updates().map(summary)).toEqual([[callId, "ACTIVE", ["JOINED", "JOINED"]]]);

      emitted.length = 0;
      await calls.hangUp(ada, callId);
      expect(updates().map(summary)).toEqual([[callId, "ENDED", ["LEFT", "LEFT"]]]);
    });

    it("is announced for a decline", async () => {
      const { bora, callId } = await ringing("events-decline");
      emitted.length = 0;

      await calls.decline(bora, callId);

      expect(updates().map(summary)).toEqual([[callId, "ENDED", ["LEFT", "DECLINED"]]]);
    });

    it("announces the ended call before the accepted one on end-and-accept", async () => {
      const { bora, callId } = await ringing("events-swap");
      const current = await activeBetween(bora, await user("events-swap-cem"));
      emitted.length = 0;

      await calls.accept(bora, callId, { endActive: true });

      expect(updates().map((view) => [view.id, view.status])).toEqual([
        [current, "ENDED"],
        [callId, "ACTIVE"],
      ]);
    });

    it("is not announced for a rejected or repeated request", async () => {
      const { ada, bora, room, callId } = await ringing("events-none");
      const stranger = await user("events-none-stranger");
      emitted.length = 0;

      await expect(calls.start(bora, room)).rejects.toBeDefined();
      await expect(calls.accept(ada, callId, {})).rejects.toBeDefined();
      await expect(calls.decline(ada, callId)).rejects.toBeDefined();
      await expect(calls.hangUp(bora, callId)).rejects.toBeDefined();
      await expect(calls.accept(stranger, callId, {})).rejects.toBeDefined();
      expect(emitted).toEqual([]);

      await calls.hangUp(ada, callId);
      emitted.length = 0;
      await calls.hangUp(ada, callId);
      expect(emitted).toEqual([]);
    });

    it("names only the two participants", async () => {
      const { ada, bora } = await ringing("events-only");

      expect(updates()[0]!.participants.map((item) => item.user.id)).toEqual([ada, bora]);
      expect((emitted[0]![1] as [CallView, string[]])[1]).toEqual([ada, bora]);
    });
  });

  describe("group rooms", () => {
    async function groupCall(prefix: string) {
      const [ada, bora, deniz, eve] = await Promise.all(
        ["ada", "bora", "deniz", "eve"].map((name) => user(`${prefix}-${name}`)),
      );
      const room = await groupRoom([ada!, bora!, deniz!], [eve!]);
      const callId = await storedCall(
        room,
        "RINGING",
        { userId: ada!, state: "JOINED" },
        { userId: bora!, state: "RINGING" },
      );
      return { ada: ada!, bora: bora!, deniz: deniz!, eve: eve!, room, callId };
    }

    function recipients(name: "call.updated" | "directory.changed"): string[][] {
      const index = name === "call.updated" ? 1 : 0;
      return emitted
        .filter(([emittedName]) => emittedName === name)
        .map(([, args]) => [...((args as unknown[])[index] as string[])].sort());
    }

    it("tells every active participant about a change, and no former one", async () => {
      const { ada, bora, deniz, callId } = await groupCall("group-update");

      const { call } = await calls.accept(bora, callId, {});

      expect(call.roomKind).toBe("GROUP");
      expect(recipients("call.updated")).toEqual([[ada, bora, deniz].sort()]);
    });

    it("unhides the room and announces the end for active participants only", async () => {
      const { ada, bora, deniz, eve, room, callId } = await groupCall("group-end");
      const hiddenAt = new Date("2026-05-01T00:00:00.000Z");
      await prisma.roomParticipant.updateMany({
        where: { roomId: room, userId: { in: [deniz, eve] } },
        data: { hiddenAt },
      });

      await calls.hangUp(ada, callId);

      const active = [ada, bora, deniz].sort();
      expect(recipients("call.updated")).toEqual([active]);
      expect(recipients("directory.changed")).toEqual([active]);
      const rows = await prisma.roomParticipant.findMany({
        where: { roomId: room, userId: { in: [deniz, eve] } },
      });
      expect(Object.fromEntries(rows.map((row) => [row.userId, row.hiddenAt]))).toEqual({
        [deniz]: null,
        [eve]: hiddenAt,
      });
      expect(await prisma.message.count({ where: { roomId: room, callId } })).toBe(1);
    });

    it("lists the live call for every active participant and no former one", async () => {
      const { bora, deniz, eve, callId } = await groupCall("group-live");
      const liveIds = async (userId: string) =>
        (await calls.listLive(userId)).calls.map((call) => call.id);

      expect(await liveIds(bora)).toEqual([callId]);
      expect(await liveIds(deniz)).toEqual([callId]);
      expect(await liveIds(eve)).toEqual([]);
    });
  });

  describe("media room gone", () => {
    it("completes an active call and leaves a ringing one alone", async () => {
      const answered = await ringing("gone-active");
      await calls.accept(answered.bora, answered.callId, {});
      const unanswered = await ringing("gone-ringing");

      await calls.mediaRoomGone(answered.callId);
      await calls.mediaRoomGone(answered.callId);
      await calls.mediaRoomGone(unanswered.callId);
      await calls.mediaRoomGone("missing-call");

      expect(await snapshot(answered.callId)).toMatchObject({
        status: "ENDED",
        outcome: "COMPLETED",
      });
      expect(await prisma.message.count({ where: { callId: answered.callId } })).toBe(1);
      expect((await snapshot(unanswered.callId)).status).toBe("RINGING");
    });
  });

  describe("media webhooks", () => {
    let app: INestApplication;

    beforeAll(async () => {
      app = await createWebhookApp(calls, {
        ...config,
        isProduction: true,
        jwtAccessSecret: "x".repeat(32),
        corsOrigins: [],
      });
    });

    afterAll(async () => {
      await app.close();
    });

    async function deliver(body: string): Promise<void> {
      const signature = await signWebhook(body, liveKit.apiKey, liveKit.apiSecret);
      await postWebhook(app.getHttpServer(), body, signature).expect(200);
    }

    async function active(prefix: string) {
      const pair = await ringing(prefix);
      await calls.accept(pair.bora, pair.callId, {});
      emitted.length = 0;
      return pair;
    }

    it("completes an active call when a participant's media leaves, once", async () => {
      const { ada, bora, callId } = await active("wh-left");
      const body = participantLeft(callId, bora);

      await deliver(body);
      await deliver(body);
      await deliver(participantLeft(callId, ada));
      await deliver(roomFinished(callId));

      expect(await snapshot(callId)).toMatchObject({ status: "ENDED", outcome: "COMPLETED" });
      expect(await prisma.message.count({ where: { callId } })).toBe(1);
      expect(emitted.filter(([name]) => name === "call.updated")).toHaveLength(1);
    });

    it("cancels a ringing call when the caller's media leaves", async () => {
      const { ada, bora, callId } = await ringing("wh-cancel");

      await deliver(participantLeft(callId, ada));

      expect(await snapshot(callId)).toMatchObject({
        status: "ENDED",
        outcome: "CANCELLED",
        participants: { [bora]: ["MISSED", null] },
      });
      expect(notify).toHaveBeenCalledTimes(1);
    });

    it.each(["ringing", "active"] as const)(
      "ends a %s call when its room finishes",
      async (state) => {
        const pair = await (state === "active" ? active : ringing)(`wh-finish-${state}`);

        await deliver(roomFinished(pair.callId));

        expect(await snapshot(pair.callId)).toMatchObject({
          status: "ENDED",
          outcome: state === "active" ? "COMPLETED" : "CANCELLED",
        });
      },
    );

    it("ignores unknown rooms, other people and events that end nothing", async () => {
      const { bora, callId } = await ringing("wh-ignore");
      const stranger = await user("wh-ignore-stranger");
      const before = await snapshot(callId);
      emitted.length = 0;

      for (const body of [
        participantLeft(callId, bora),
        participantLeft(callId, stranger),
        participantLeft("missing-call", bora),
        roomFinished("missing-call"),
        JSON.stringify({ event: "room_finished", room: { name: callId } }),
        JSON.stringify({ event: "participant_joined", room: { name: `call_${callId}` } }),
        JSON.stringify({ event: "egress_started" }),
      ]) {
        await deliver(body);
      }

      expect(await snapshot(callId)).toEqual(before);
      expect(emitted).toEqual([]);
    });

    it("changes nothing for a forged event", async () => {
      const { callId } = await active("wh-forged");
      const body = roomFinished(callId);

      await postWebhook(
        app.getHttpServer(),
        body,
        await signWebhook(body, liveKit.apiKey, "z".repeat(32)),
      ).expect(401);

      expect((await snapshot(callId)).status).toBe("ACTIVE");
    });
  });

  describe("ringing timeout", () => {
    let sweeper: CallSweeperService;

    beforeEach(async () => {
      // Earlier tests leave calls ringing, which the sweep would otherwise work through first.
      await prisma.call.deleteMany({ where: { roomId: { in: roomIds } } });
      jest.useFakeTimers({ doNotFake: ["nextTick", "setImmediate", "queueMicrotask"] });
    });

    afterEach(() => {
      sweeper.onModuleDestroy();
      jest.useRealTimers();
    });

    function bootSweeper(): CallSweeperService {
      // An unreachable media server, so these tests can never end an active call in the database.
      sweeper = new CallSweeperService(
        calls,
        prisma,
        config as unknown as AppConfigService,
        {
          listRoomNames: () => Promise.reject(new Error("unreachable")),
        } as unknown as LiveKitClient,
      );
      sweeper.onApplicationBootstrap();
      return sweeper;
    }

    // The database answers on real I/O, which fake timers do not advance.
    async function waitForStatus(callId: string, status: CallStatus): Promise<void> {
      for (let attempt = 0; attempt < 500; attempt += 1) {
        if ((await snapshot(callId)).status === status) {
          return;
        }
      }
      throw new Error(`call never became ${status}`);
    }

    async function endedWithinMs(callId: string): Promise<number> {
      const row = await prisma.call.findUniqueOrThrow({ where: { id: callId } });
      return row.endedAt!.getTime() - row.ringExpiresAt.getTime();
    }

    it("misses an unanswered call within 5 seconds of its expiry, not before", async () => {
      bootSweeper();
      const { ada, bora, callId } = await ringing("timer");

      jest.advanceTimersByTime(29_000);
      for (let read = 0; read < 20; read += 1) {
        expect((await snapshot(callId)).status).toBe("RINGING");
      }

      jest.advanceTimersByTime(1_000);
      await waitForStatus(callId, "ENDED");

      expect(await snapshot(callId)).toEqual({
        status: "ENDED",
        outcome: "MISSED",
        liveRoomId: null,
        participants: { [ada]: ["LEFT", null], [bora]: ["MISSED", null] },
      });
      const late = await endedWithinMs(callId);
      expect(late).toBeGreaterThanOrEqual(0);
      expect(late).toBeLessThanOrEqual(5_000);
    });

    it("misses a call left ringing by a restarted API, which has no timer for it", async () => {
      // No sweeper is listening while this starts, as if another process had started it.
      const { callId } = await ringing("restart");
      jest.advanceTimersByTime(31_000);
      expect((await snapshot(callId)).status).toBe("RINGING");

      bootSweeper();
      jest.advanceTimersByTime(2_000);
      await waitForStatus(callId, "ENDED");

      expect((await snapshot(callId)).outcome).toBe("MISSED");
      expect(await endedWithinMs(callId)).toBeLessThanOrEqual(5_000);
    });

    it("leaves an accepted call alone when its ring time passes", async () => {
      bootSweeper();
      const { bora, callId } = await ringing("answered");
      await calls.accept(bora, callId, {});
      emitted.length = 0;

      jest.advanceTimersByTime(40_000);
      await sweeper.sweepExpiredRings();
      await calls.timeout(callId);

      expect((await snapshot(callId)).status).toBe("ACTIVE");
      expect(emitted).toEqual([]);
    });

    it("does nothing before expiry or for a missing call", async () => {
      bootSweeper();
      const { callId } = await ringing("early");

      await calls.timeout(callId);
      await calls.timeout("missing-call");

      expect((await snapshot(callId)).status).toBe("RINGING");
    });

    it("settles an accept that races the timeout one way or the other", async () => {
      bootSweeper();
      for (let round = 0; round < 8; round += 1) {
        const { bora, callId } = await ringing(`photo${round}`);
        await expire(callId);

        const [accepted, timedOut] = await Promise.allSettled([
          calls.accept(bora, callId, {}),
          calls.timeout(callId),
        ]);

        expect(timedOut.status).toBe("fulfilled");
        const state = await snapshot(callId);
        expect([state.status, state.outcome]).toEqual(
          accepted.status === "fulfilled" ? ["ACTIVE", null] : ["ENDED", "MISSED"],
        );
        expect(await prisma.message.count({ where: { callId } })).toBe(
          accepted.status === "fulfilled" ? 0 : 1,
        );
      }
    });

    it("starts no timers while calls are disabled", () => {
      config.callsConfigured = false;
      bootSweeper();
      config.callsConfigured = true;

      expect(jest.getTimerCount()).toBe(0);
    });
  });

  describe("switched off", () => {
    async function switchedOffWhileRinging(prefix: string) {
      const pair = await ringing(prefix);
      callsSetting.enabled = false;
      emitted.length = 0;
      return pair;
    }

    it("rejects a new call, writes and announces nothing, and allows it once back on", async () => {
      const [a, b] = await Promise.all(["switch-a", "switch-b"].map(user));
      const room = await privateRoom(a!, b!);
      callsSetting.enabled = false;
      emitted.length = 0;

      await expect(calls.start(a!, room)).rejects.toEqual(rejection(ErrorCode.CALLS_DISABLED));

      expect(await callsIn(room)).toEqual([]);
      expect(emitted).toEqual([]);

      callsSetting.enabled = true;
      await expect(calls.start(a!, room)).resolves.toMatchObject({ call: { status: "RINGING" } });
    });

    it("lets a ringing call be listed and accepted, then hung up", async () => {
      const { ada, bora, callId } = await switchedOffWhileRinging("off-accept");

      expect((await calls.listLive(bora)).calls.map((call) => call.id)).toEqual([callId]);
      const accepted = await calls.accept(bora, callId, {});
      expect(accepted.call.status).toBe("ACTIVE");
      expect(accepted.connection.token).toEqual(expect.any(String));
      expect((await calls.listLive(ada)).calls.map((call) => call.id)).toEqual([callId]);

      await calls.hangUp(ada, callId);

      expect(await snapshot(callId)).toMatchObject({ status: "ENDED", outcome: "COMPLETED" });
      expect(emitted.filter(([name]) => name === "call.updated")).toHaveLength(2);
    });

    it("lets a busy callee end the current call and accept the ringing one", async () => {
      const first = await ringing("off-busy-first");
      await calls.accept(first.bora, first.callId, {});
      const cem = await user("off-busy-cem");
      const { call: second } = await calls.start(cem, await privateRoom(cem, first.bora));
      callsSetting.enabled = false;

      await calls.accept(first.bora, second.id, { endActive: true });

      expect((await snapshot(first.callId)).status).toBe("ENDED");
      expect((await snapshot(second.id)).status).toBe("ACTIVE");
    });

    it("lets a ringing call be declined", async () => {
      const { bora, callId } = await switchedOffWhileRinging("off-decline");

      await calls.decline(bora, callId);

      expect(await snapshot(callId)).toMatchObject({ status: "ENDED", outcome: "DECLINED" });
    });

    it("keeps accepting verified webhooks", async () => {
      const { bora, callId } = await ringing("off-webhook");
      await calls.accept(bora, callId, {});
      callsSetting.enabled = false;
      const app = await createWebhookApp(calls, {
        ...config,
        isProduction: true,
        jwtAccessSecret: "x".repeat(32),
        corsOrigins: [],
      });
      const body = participantLeft(callId, bora);

      await postWebhook(
        app.getHttpServer(),
        body,
        await signWebhook(body, liveKit.apiKey, liveKit.apiSecret),
      ).expect(200);
      await app.close();

      expect(await snapshot(callId)).toMatchObject({ status: "ENDED", outcome: "COMPLETED" });
    });

    it("still sweeps expired rings and missing media rooms after a restart", async () => {
      // Both sweeps are global, so earlier tests' calls would be worked through too.
      await prisma.call.deleteMany({ where: { roomId: { in: roomIds } } });
      const unanswered = await ringing("off-sweep-ring");
      const answered = await ringing("off-sweep-media");
      await calls.accept(answered.bora, answered.callId, {});
      await expire(unanswered.callId);
      await prisma.call.update({
        where: { id: answered.callId },
        data: { answeredAt: new Date(Date.now() - 2 * MEDIA_ROOM_GRACE_MS) },
      });
      callsSetting.enabled = false;
      const sweeper = new CallSweeperService(
        calls,
        prisma,
        config as unknown as AppConfigService,
        {
          listRoomNames: () => Promise.resolve([]),
        } as unknown as LiveKitClient,
      );

      sweeper.onApplicationBootstrap();
      await sweeper.sweepExpiredRings();
      // The boot sweep of media rooms is not awaitable.
      for (let attempt = 0; attempt < 500; attempt += 1) {
        if ((await snapshot(answered.callId)).status === "ENDED") {
          break;
        }
      }
      sweeper.onModuleDestroy();

      expect(await snapshot(unanswered.callId)).toMatchObject({
        status: "ENDED",
        outcome: "MISSED",
      });
      expect(await snapshot(answered.callId)).toMatchObject({
        status: "ENDED",
        outcome: "COMPLETED",
      });
    });
  });

  describe("live list", () => {
    it("returns only live calls where the caller is still ringing or joined", async () => {
      const [me, a, b, c, d] = await Promise.all(["me", "a", "b", "c", "d"].map(user));
      const ringing = await storedCall(
        await privateRoom(me!, a!),
        "RINGING",
        { userId: a!, state: "JOINED" },
        { userId: me!, state: "RINGING" },
      );
      const joined = await storedCall(
        await privateRoom(me!, b!),
        "ACTIVE",
        { userId: me!, state: "JOINED" },
        { userId: b!, state: "JOINED" },
      );
      await storedCall(
        await privateRoom(me!, c!),
        "ENDED",
        { userId: me!, state: "LEFT" },
        { userId: c!, state: "LEFT" },
      );
      await storedCall(
        await privateRoom(me!, d!),
        "ACTIVE",
        { userId: d!, state: "JOINED" },
        { userId: me!, state: "DECLINED" },
      );
      await storedCall(
        await privateRoom(a!, c!),
        "RINGING",
        { userId: c!, state: "JOINED" },
        { userId: a!, state: "RINGING" },
      );

      const { calls: live } = await calls.listLive(me!);

      expect(live.map((call) => call.id).sort()).toEqual([ringing, joined].sort());
      for (const call of live) {
        expect(callViewSchema.safeParse(call).success).toBe(true);
      }
    });
  });
});
