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
import { mockDeriveKey } from "../config/mock-derive-key";
import { fakeFilesSettings } from "../system-settings/files-settings.fake";

import { createWebhookApp } from "./calls-webhook.app";
import {
  participantJoined,
  participantLeft,
  postWebhook,
  roomFinished,
  signWebhook,
} from "./livekit-webhook.fixture";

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
  const projectIds: string[] = [];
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
    removeUserFromRoom: jest.fn(),
  } as unknown as RealtimePublisher;
  const notify = jest.fn();
  const mediaServer = new LiveKitServerClient(config as unknown as AppConfigService);
  const removeMedia = jest.spyOn(mediaServer, "removeParticipant");

  let prisma: PrismaService;
  let calls: CallsService;

  beforeAll(async () => {
    prisma = new PrismaService(config as unknown as AppConfigService);
    await prisma.$connect();
    const appConfig = config as unknown as AppConfigService;
    calls = new CallsService(prisma, appConfig, settings, mediaServer, realtime, {
      notify,
    } as unknown as NotificationService);
  });

  beforeEach(() => {
    emitted.length = 0;
    callsSetting.enabled = true;
    notify.mockReset().mockResolvedValue(undefined);
    removeMedia.mockReset().mockResolvedValue(undefined);
  });

  afterAll(async () => {
    await prisma.room.deleteMany({ where: { id: { in: roomIds } } });
    await prisma.project.deleteMany({ where: { id: { in: projectIds } } });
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

  async function groupRoom(activeIds: string[], formerIds: string[] = []): Promise<string> {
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

  async function workspaceRoom(userId: string, kind: "ANNOUNCEMENT" | "CHAT"): Promise<string> {
    const slug = `calls-it-${kind.toLowerCase()}-${suffix}`;
    const project = await prisma.project.create({
      data: {
        name: "calls",
        slug,
        memberships: { create: { userId, role: "ADMIN" } },
        workspaces: { create: { name: "calls", slug, position: 0 } },
      },
      select: { id: true, workspaces: { select: { id: true } } },
    });
    projectIds.push(project.id);
    const room = await prisma.room.create({
      data: { name: "calls", slug, kind, position: 0, workspaceId: project.workspaces[0]!.id },
      select: { id: true },
    });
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

  function roomsService(): RoomsService {
    return new RoomsService(
      prisma,
      realtime,
      new MessageFilesService(prisma, {} as StorageService, fakeFilesSettings()),
      calls,
    );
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

    it("rings every other active participant of a group", async () => {
      const [ada, bora, cem, deniz] = await Promise.all(
        ["ring-ada", "ring-bora", "ring-cem", "ring-deniz"].map(user),
      );
      const room = await groupRoom([ada!, bora!, cem!], [deniz!]);

      const { call } = await calls.start(ada!, room);

      expect(call).toMatchObject({ roomKind: "GROUP", status: "RINGING", callerId: ada });
      expect((await snapshot(call.id)).participants).toEqual({
        [ada!]: ["JOINED", ada],
        [bora!]: ["RINGING", null],
        [cem!]: ["RINGING", null],
      });
    });

    it("rejects a group with nobody else left", async () => {
      const [ada, deniz] = await Promise.all(["solo-ada", "solo-deniz"].map(user));
      const room = await groupRoom([ada!], [deniz!]);

      await expect(calls.start(ada!, room)).rejects.toEqual(rejection(ErrorCode.USER_NOT_FOUND));
      expect(await callsIn(room)).toEqual([]);
    });

    it("rejects a participant who left the group", async () => {
      const [ada, bora, deniz] = await Promise.all(["gone-a", "gone-b", "gone-d"].map(user));
      const room = await groupRoom([ada!, bora!], [deniz!]);

      await expect(calls.start(deniz!, room)).rejects.toEqual(rejection(ErrorCode.ROOM_NOT_FOUND));
      expect(await callsIn(room)).toEqual([]);
    });

    it.each(["ANNOUNCEMENT", "CHAT"] as const)("rejects a %s room", async (kind) => {
      const ada = await user(`workspace-${kind}`);
      const room = await workspaceRoom(ada, kind);

      await expect(calls.start(ada, room)).rejects.toEqual(rejection(ErrorCode.ROOM_KIND_INVALID));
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
      const rooms = roomsService();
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
        roomKind: "PRIVATE",
        roomName: null,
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

  async function groupRinging(prefix: string) {
    const [ada, bora, cem] = await Promise.all(
      ["ada", "bora", "cem"].map((name) => user(`${prefix}-${name}`)),
    );
    const room = await groupRoom([ada!, bora!, cem!]);
    const { call } = await calls.start(ada!, room);
    emitted.length = 0;
    return { ada: ada!, bora: bora!, cem: cem!, room, callId: call.id };
  }

  async function groupActive(prefix: string) {
    const group = await groupRinging(prefix);
    await calls.accept(group.bora, group.callId, {});
    emitted.length = 0;
    return group;
  }

  function stored(callId: string) {
    return prisma.call.findUniqueOrThrow({
      where: { id: callId },
      include: { participants: { orderBy: { userId: "asc" } } },
    });
  }

  function emittedNames(): string[] {
    return emitted.map(([name]) => name);
  }

  describe("group decline and hang-up", () => {
    it("keeps ringing when one of two declines", async () => {
      const { ada, bora, cem, callId } = await groupRinging("g-dec-one");

      const view = await calls.decline(bora, callId);

      expect(view.status).toBe("RINGING");
      expect((await snapshot(callId)).participants).toEqual({
        [ada]: ["JOINED", ada],
        [bora]: ["DECLINED", null],
        [cem]: ["RINGING", null],
      });
      expect(emittedNames()).toEqual(["call.updated"]);
    });

    it("ends as declined once everyone declined", async () => {
      const { ada, bora, cem, callId } = await groupRinging("g-dec-all");
      await calls.decline(bora, callId);

      const view = await calls.decline(cem, callId);

      expect(view).toMatchObject({ status: "ENDED", outcome: "DECLINED" });
      expect((await snapshot(callId)).participants).toEqual({
        [ada]: ["LEFT", null],
        [bora]: ["DECLINED", null],
        [cem]: ["DECLINED", null],
      });
    });

    it("stays active when someone declines an answered call", async () => {
      const { cem, callId } = await groupActive("g-dec-active");

      const view = await calls.decline(cem, callId);

      expect(view.status).toBe("ACTIVE");
      expect((await snapshot(callId)).participants[cem]).toEqual(["DECLINED", null]);
    });

    it("stays active when one of three leaves, and advances the view", async () => {
      const { ada, bora, cem, callId } = await groupActive("g-leave-one");
      const { call: before } = await calls.accept(cem, callId, {});

      const view = await calls.hangUp(bora, callId);

      expect(view.status).toBe("ACTIVE");
      expect(Date.parse(view.updatedAt)).toBeGreaterThan(Date.parse(before.updatedAt));
      expect((await snapshot(callId)).participants).toEqual({
        [ada]: ["JOINED", ada],
        [bora]: ["LEFT", null],
        [cem]: ["JOINED", cem],
      });
    });

    it("completes when the last joined participant leaves", async () => {
      const { ada, bora, cem, callId } = await groupActive("g-leave-last");
      await calls.hangUp(ada, callId);
      expect((await snapshot(callId)).status).toBe("ACTIVE");

      const view = await calls.hangUp(bora, callId);

      expect(view).toMatchObject({ status: "ENDED", outcome: "COMPLETED" });
      expect((await snapshot(callId)).participants[cem]).toEqual(["MISSED", null]);
      expect(await prisma.message.count({ where: { callId } })).toBe(1);
    });

    it("cancels when the caller hangs up before anyone answers", async () => {
      const { ada, bora, cem, callId } = await groupRinging("g-cancel");

      const view = await calls.hangUp(ada, callId);

      expect(view).toMatchObject({ status: "ENDED", outcome: "CANCELLED" });
      expect((await snapshot(callId)).participants).toEqual({
        [ada]: ["LEFT", null],
        [bora]: ["MISSED", null],
        [cem]: ["MISSED", null],
      });
    });

    it("writes and announces nothing for a rejected or repeated request", async () => {
      const { ada, bora, cem, callId } = await groupActive("g-silent");
      const live = await stored(callId);

      await expect(calls.decline(bora, callId)).rejects.toEqual(
        rejection(ErrorCode.CALL_NOT_RINGING),
      );
      await expect(calls.hangUp(cem, callId)).rejects.toEqual(rejection(ErrorCode.CALL_NOT_JOINED));
      expect(await stored(callId)).toEqual(live);
      expect(emitted).toEqual([]);

      await calls.hangUp(ada, callId);
      await calls.hangUp(bora, callId);
      const ended = await stored(callId);
      emitted.length = 0;

      await expect(calls.hangUp(bora, callId)).resolves.toMatchObject({ status: "ENDED" });
      expect(await stored(callId)).toEqual(ended);
      expect(emitted).toEqual([]);
    });

    it("ends exactly once when the last two leave together", async () => {
      for (let round = 0; round < 8; round += 1) {
        const { ada, bora, callId } = await groupActive(`g-both${round}`);

        await Promise.all([calls.hangUp(ada, callId), calls.hangUp(bora, callId)]);

        expect(await snapshot(callId)).toMatchObject({ status: "ENDED", outcome: "COMPLETED" });
        expect(await prisma.message.count({ where: { callId } })).toBe(1);
      }
    });
  });

  function notified() {
    return notify.mock.calls.map(([input]) => notifyInputSchema.parse(input));
  }

  describe("group missed-call notifications", () => {
    it("notifies a missed ring in a completed call, naming the group", async () => {
      const { ada, bora, cem, room, callId } = await groupActive("n-done");
      await prisma.room.update({ where: { id: room }, data: { name: "Project Team" } });

      await calls.hangUp(ada, callId);
      await calls.hangUp(bora, callId);

      expect((await snapshot(callId)).status).toBe("ENDED");
      expect(notified()).toEqual([
        {
          userId: cem,
          type: "call.missed",
          title: "Missed call from n-done-ada in Project Team",
          body: "You missed a call from n-done-ada in Project Team.",
          data: {
            callId,
            roomId: room,
            roomKind: "GROUP",
            roomName: "Project Team",
            callerId: ada,
            callerName: "n-done-ada",
            callerEmail: expect.stringContaining("n-done-ada") as string,
          },
        },
      ]);
    });

    it("names an unnamed group as each recipient sees it", async () => {
      const { ada, bora, cem, callId } = await groupRinging("n-unnamed");

      await calls.hangUp(ada, callId);

      const names = Object.fromEntries(
        notified().map((input) => [
          input.userId,
          callMissedNotificationDataSchema.parse(input.data).roomName,
        ]),
      );
      expect(names).toEqual({
        [bora]: "n-unnamed-ada, n-unnamed-cem",
        [cem]: "n-unnamed-ada, n-unnamed-bora",
      });
    });

    it("notifies nobody who declined or joined", async () => {
      const declined = await groupRinging("n-declined");
      await calls.decline(declined.bora, declined.callId);
      await calls.decline(declined.cem, declined.callId);
      const joined = await groupActive("n-joined");
      await calls.join(joined.cem, joined.callId, {});
      await calls.hangUp(joined.ada, joined.callId);
      await calls.hangUp(joined.bora, joined.callId);
      await calls.hangUp(joined.cem, joined.callId);

      expect((await snapshot(joined.callId)).status).toBe("ENDED");
      expect(notify).not.toHaveBeenCalled();
    });

    it("skips the participant who declined a cancelled call", async () => {
      const { ada, bora, cem, callId } = await groupRinging("n-skip");
      await calls.decline(bora, callId);

      await calls.hangUp(ada, callId);

      expect(notified().map((input) => input.userId)).toEqual([cem]);
    });
  });

  describe("group accept and join", () => {
    it("lets two people answer at the same moment", async () => {
      for (let round = 0; round < 5; round += 1) {
        const { ada, bora, cem, callId } = await groupRinging(`g-two${round}`);

        const responses = await Promise.all([
          calls.accept(bora, callId, {}),
          calls.accept(cem, callId, {}),
        ]);

        expect(responses.map((item) => item.connection.token)).toEqual([
          expect.any(String),
          expect.any(String),
        ]);
        expect(await snapshot(callId)).toMatchObject({
          status: "ACTIVE",
          participants: {
            [ada]: ["JOINED", ada],
            [bora]: ["JOINED", bora],
            [cem]: ["JOINED", cem],
          },
        });
      }
    });

    it("versions the later of two concurrent answers after the earlier one", async () => {
      const joinedIn = (view: CallView) =>
        view.participants.filter((item) => item.state === "JOINED").length;
      for (let round = 0; round < 8; round += 1) {
        const { bora, cem, callId } = await groupRinging(`g-version${round}`);

        const responses = await Promise.all([
          calls.accept(bora, callId, {}),
          calls.accept(cem, callId, {}),
        ]);

        const [earlier, later] = responses
          .map((item) => item.call)
          .sort((left, right) => joinedIn(left) - joinedIn(right));
        expect(Date.parse(later!.updatedAt)).toBeGreaterThan(Date.parse(earlier!.updatedAt));
        expect((await stored(callId)).updatedAt.toISOString()).toBe(later!.updatedAt);
      }
    });

    it("keeps the answer time when someone answers a call in progress", async () => {
      const { cem, callId } = await groupActive("g-late");
      const { answeredAt } = await stored(callId);

      const { call } = await calls.accept(cem, callId, {});

      expect(call.answeredAt).toBe(answeredAt!.toISOString());
    });

    it("rejects an accept once the participant is no longer ringing", async () => {
      const { ada, bora, cem, callId } = await groupActive("g-notringing");
      await prisma.callParticipant.update({
        where: { callId_userId: { callId, userId: cem } },
        data: { state: "MISSED" },
      });

      await expect(calls.accept(cem, callId, {})).rejects.toEqual(
        rejection(ErrorCode.CALL_NOT_RINGING),
      );
      await calls.hangUp(ada, callId);
      await calls.hangUp(bora, callId);
      await expect(calls.accept(cem, callId, {})).rejects.toEqual(
        rejection(ErrorCode.CALL_NOT_RINGING),
      );
    });

    it("lets a participant rejoin after leaving", async () => {
      const { bora, callId } = await groupActive("g-rejoin");
      await calls.hangUp(bora, callId);

      const response = await calls.join(bora, callId, {});

      expect(startCallResponseSchema.safeParse(response).success).toBe(true);
      expect(response.call.participants.find((item) => item.user.id === bora)).toMatchObject({
        state: "JOINED",
        leftAt: null,
      });
    });

    it("lets someone join after declining or missing the ring", async () => {
      const { bora, cem, callId } = await groupRinging("g-after");
      await calls.decline(cem, callId);
      await calls.accept(bora, callId, {});

      await calls.join(cem, callId, {});
      expect((await snapshot(callId)).participants[cem]).toEqual(["JOINED", cem]);

      await calls.hangUp(cem, callId);
      await prisma.callParticipant.update({
        where: { callId_userId: { callId, userId: cem } },
        data: { state: "MISSED" },
      });
      await calls.join(cem, callId, {});
      expect((await snapshot(callId)).participants[cem]).toEqual(["JOINED", cem]);
    });

    it.each(["RINGING", "ACTIVE"] as const)(
      "adds a member who was added to the group while the call was %s",
      async (status) => {
        const start = status === "ACTIVE" ? groupActive : groupRinging;
        const { room, callId } = await start(`g-added-${status}`);
        const deniz = await user(`g-added-deniz-${status}`);
        await prisma.roomParticipant.create({ data: { roomId: room, userId: deniz } });

        const { call } = await calls.join(deniz, callId, {});

        expect(call.status).toBe("ACTIVE");
        expect(call.answeredAt).not.toBeNull();
        expect((await snapshot(callId)).participants[deniz]).toEqual(["JOINED", deniz]);
        expect(emittedNames()).toEqual(["call.updated"]);
      },
    );

    it("hides a live or ended call from outsiders and former participants", async () => {
      const { ada, bora, cem, room, callId } = await groupActive("g-hidden");
      const stranger = await user("g-hidden-stranger");
      await prisma.roomParticipant.update({
        where: { roomId_userId: { roomId: room, userId: cem } },
        data: { leftAt: new Date(), leftSequence: 0, nameAtLeave: "group" },
      });
      const before = await stored(callId);

      for (const [userId, id] of [
        [cem, callId],
        [stranger, callId],
        [bora, "missing-call"],
      ] as const) {
        await expect(calls.join(userId, id, {})).rejects.toEqual(
          rejection(ErrorCode.CALL_NOT_FOUND),
        );
      }
      expect(await stored(callId)).toEqual(before);
      expect(emitted).toEqual([]);

      await calls.hangUp(ada, callId);
      await calls.hangUp(bora, callId);
      await expect(calls.join(cem, callId, {})).rejects.toEqual(
        rejection(ErrorCode.CALL_NOT_FOUND),
      );
    });

    it("rejects joining a private call", async () => {
      const { bora, callId } = await ringing("j-private");
      const stranger = await user("j-private-stranger");
      emitted.length = 0;

      await expect(calls.join(bora, callId, {})).rejects.toEqual(
        rejection(ErrorCode.ROOM_KIND_INVALID),
      );
      await expect(calls.join(stranger, callId, {})).rejects.toEqual(
        rejection(ErrorCode.CALL_NOT_FOUND),
      );
      expect((await snapshot(callId)).status).toBe("RINGING");
      expect(emitted).toEqual([]);
    });

    it("rejects joining an ended call", async () => {
      const { ada, bora, callId } = await groupRinging("g-over");
      await calls.hangUp(ada, callId);
      const ended = await stored(callId);
      emitted.length = 0;

      await expect(calls.join(bora, callId, {})).rejects.toEqual(rejection(ErrorCode.CALL_ENDED));
      expect(await stored(callId)).toEqual(ended);
      expect(emitted).toEqual([]);
    });

    it("rejects while not configured, but not while only switched off", async () => {
      const { bora, callId } = await groupActive("g-config");
      await calls.hangUp(bora, callId);
      config.callsConfigured = false;

      await expect(calls.join(bora, callId, {})).rejects.toEqual(
        rejection(ErrorCode.CALLS_DISABLED),
      );

      config.callsConfigured = true;
      callsSetting.enabled = false;
      await calls.join(bora, callId, {});
      expect((await snapshot(callId)).participants[bora]).toEqual(["JOINED", bora]);
    });

    it("rejects a second join of the same call, even with endActive", async () => {
      const { bora, callId } = await groupActive("g-same");
      const before = await stored(callId);

      for (const input of [{}, { endActive: true }]) {
        await expect(calls.join(bora, callId, input)).rejects.toEqual(
          rejection(ErrorCode.CALL_BUSY),
        );
      }
      expect(await stored(callId)).toEqual(before);
      expect(emitted).toEqual([]);
    });

    it("leaves another group call to join with endActive, and only then", async () => {
      const first = await groupActive("g-swap-first");
      const second = await groupActive("g-swap-second");
      await prisma.roomParticipant.create({ data: { roomId: second.room, userId: first.bora } });

      await expect(calls.join(first.bora, second.callId, {})).rejects.toEqual(
        rejection(ErrorCode.CALL_BUSY),
      );
      expect(emitted).toEqual([]);

      await calls.join(first.bora, second.callId, { endActive: true });

      expect(await snapshot(first.callId)).toMatchObject({
        status: "ACTIVE",
        participants: { [first.bora]: ["LEFT", null] },
      });
      expect((await snapshot(second.callId)).participants[first.bora]).toEqual([
        "JOINED",
        first.bora,
      ]);
      expect(emittedNames()).toEqual(["call.updated", "call.updated"]);
    });

    it("ends a private call to join a group call with endActive", async () => {
      const group = await groupActive("g-from-private");
      const current = await activeBetween(group.cem, await user("g-from-private-other"));

      await calls.join(group.cem, group.callId, { endActive: true });

      expect(await snapshot(current)).toMatchObject({ status: "ENDED", outcome: "COMPLETED" });
      expect((await snapshot(group.callId)).participants[group.cem]).toEqual(["JOINED", group.cem]);
    });

    it("keeps the group call going when its member accepts a private call", async () => {
      const group = await groupActive("g-to-private");
      const other = await user("g-to-private-other");
      const { call } = await calls.start(other, await privateRoom(other, group.bora));

      await calls.accept(group.bora, call.id, { endActive: true });

      expect(await snapshot(group.callId)).toMatchObject({
        status: "ACTIVE",
        participants: { [group.ada]: ["JOINED", group.ada], [group.bora]: ["LEFT", null] },
      });
    });

    it("settles a join that races the last leave", async () => {
      for (let round = 0; round < 8; round += 1) {
        const { ada, bora, cem, callId } = await groupActive(`g-race${round}`);
        await calls.hangUp(bora, callId);

        const [joined, left] = await Promise.allSettled([
          calls.join(cem, callId, {}),
          calls.hangUp(ada, callId),
        ]);

        expect(left.status).toBe("fulfilled");
        const state = await snapshot(callId);
        if (joined.status === "fulfilled") {
          expect(state.status).toBe("ACTIVE");
          expect(state.participants[cem]).toEqual(["JOINED", cem]);
        } else {
          expect(joined.reason).toMatchObject({ code: ErrorCode.CALL_ENDED });
          expect(state.status).toBe("ENDED");
        }
      }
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

  describe("leaving the group", () => {
    function callUpdates() {
      return emitted
        .filter(([name]) => name === "call.updated")
        .map(([, args]) => {
          const [view, recipients] = args as [CallView, string[]];
          return { view, recipients: [...recipients].sort() };
        });
    }

    function stateIn(view: CallView, userId: string) {
      return view.participants.find((item) => item.user.id === userId)?.state;
    }

    function hasLeftRoom(roomId: string, userId: string) {
      return prisma.roomParticipant
        .findUniqueOrThrow({ where: { roomId_userId: { roomId, userId } } })
        .then((row) => row.leftAt !== null);
    }

    it("takes a joined member out of the call and tells them once", async () => {
      const { ada, bora, cem, room, callId } = await groupActive("l-joined");

      await roomsService().removeParticipant(ada, room, bora);

      expect(await snapshot(callId)).toMatchObject({ status: "ACTIVE" });
      expect((await snapshot(callId)).participants[bora]).toEqual(["LEFT", null]);
      const [update, ...rest] = callUpdates();
      expect(rest).toEqual([]);
      expect(update!.recipients).toEqual([ada, bora, cem].sort());
      expect(stateIn(update!.view, bora)).toBe("LEFT");
      expect(removeMedia.mock.calls).toEqual([[callId, bora]]);

      emitted.length = 0;
      await calls.accept(cem, callId, {});
      expect(callUpdates().map((item) => item.recipients)).toEqual([[ada, cem].sort()]);
    });

    it("closes the ring of a removed member without a missed call", async () => {
      const { ada, bora, cem, room, callId } = await groupActive("l-ringing");

      await roomsService().removeParticipant(bora, room, cem);

      expect((await snapshot(callId)).participants[cem]).toEqual(["LEFT", null]);
      const [update] = callUpdates();
      expect(update!.recipients).toEqual([ada, bora, cem].sort());
      expect(stateIn(update!.view, cem)).toBe("LEFT");
      expect(notified()).toEqual([]);
      await expect(calls.accept(cem, callId, {})).rejects.toEqual(
        rejection(ErrorCode.CALL_NOT_RINGING),
      );
    });

    it("completes the call when its last joined participant leaves the group", async () => {
      const { ada, bora, cem, room, callId } = await groupActive("l-last");
      await calls.hangUp(bora, callId);
      emitted.length = 0;

      await roomsService().removeParticipant(ada, room, ada);

      expect(await snapshot(callId)).toMatchObject({ status: "ENDED", outcome: "COMPLETED" });
      expect((await snapshot(callId)).participants[ada]).toEqual(["LEFT", null]);
      expect(await prisma.message.count({ where: { callId } })).toBe(1);
      expect(callUpdates().map((item) => item.recipients)).toEqual([[ada, bora, cem].sort()]);
      expect(notified().map((item) => item.userId)).toEqual([cem]);
      expect(removeMedia.mock.calls).toEqual([[callId, ada]]);
    });

    it("cuts the media of a member who had already left the call, without a call update", async () => {
      const { ada, cem, room, callId } = await groupActive("l-declined");
      await calls.decline(cem, callId);
      emitted.length = 0;

      await roomsService().removeParticipant(ada, room, cem);

      expect((await snapshot(callId)).participants[cem]).toEqual(["DECLINED", null]);
      expect(callUpdates()).toEqual([]);
      expect(removeMedia.mock.calls).toEqual([[callId, cem]]);
    });

    it("leaves the media server alone when the group has no live call", async () => {
      const [ada, bora] = await Promise.all(["l-idle-ada", "l-idle-bora"].map(user));
      const room = await groupRoom([ada!, bora!]);

      await roomsService().removeParticipant(ada!, room, bora!);

      expect(removeMedia).not.toHaveBeenCalled();
    });

    it("changes the group even when the media server cannot be reached", async () => {
      const { ada, bora, room, callId } = await groupActive("l-offline");
      removeMedia.mockRejectedValueOnce(new Error("connect ECONNREFUSED"));

      await expect(roomsService().removeParticipant(ada, room, bora)).resolves.toBeUndefined();

      expect(await hasLeftRoom(room, bora)).toBe(true);
      expect((await snapshot(callId)).participants[bora]).toEqual(["LEFT", null]);
    });

    it("ends exactly once when a removal races the last hang-up", async () => {
      for (let round = 0; round < 8; round += 1) {
        const { ada, bora, cem, room, callId } = await groupActive(`l-race${round}`);
        await calls.hangUp(bora, callId);

        await Promise.all([
          roomsService().removeParticipant(bora, room, cem),
          calls.hangUp(ada, callId),
        ]);

        expect(await hasLeftRoom(room, cem)).toBe(true);
        expect(await snapshot(callId)).toMatchObject({ status: "ENDED", outcome: "COMPLETED" });
        expect(await prisma.message.count({ where: { callId } })).toBe(1);
      }
    });
  });

  describe("media webhooks", () => {
    let app: INestApplication;

    beforeAll(async () => {
      app = await createWebhookApp(calls, {
        ...config,
        isProduction: true,
        deriveKey: mockDeriveKey("x".repeat(32)),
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

    async function sessionOf(callId: string, userId: string): Promise<string> {
      const row = await prisma.callParticipant.findUniqueOrThrow({
        where: { callId_userId: { callId, userId } },
      });
      return row.joinedAt!.toISOString();
    }

    it("puts each join's time in its media token", async () => {
      const { ada, bora, cem, callId } = await groupRinging("wh-token");
      const verifier = new TokenVerifier(liveKit.apiKey, liveKit.apiSecret);
      const metadataOf = async (token: string) => (await verifier.verify(token)).metadata;

      const accepted = await calls.accept(bora, callId, {});
      const joined = await calls.join(cem, callId, {});
      const solo = await user("wh-token-solo");
      const { call, connection } = await calls.start(solo, await groupRoom([solo, ada]));

      expect(await metadataOf(accepted.connection.token)).toBe(await sessionOf(callId, bora));
      expect(await metadataOf(joined.connection.token)).toBe(await sessionOf(callId, cem));
      expect(await metadataOf(connection.token)).toBe(await sessionOf(call.id, call.callerId));
    });

    it("ignores a late leave from a session before the rejoin", async () => {
      const { bora, callId } = await groupActive("wh-stale");
      const earlier = await sessionOf(callId, bora);
      await calls.hangUp(bora, callId);
      await calls.join(bora, callId, {});
      const before = await stored(callId);
      emitted.length = 0;

      await deliver(participantLeft(callId, bora, earlier));

      expect(await stored(callId)).toEqual(before);
      expect(emitted).toEqual([]);
    });

    it.each(["its current session", "no session"] as const)(
      "applies a leave with %s to that participant only",
      async (kind) => {
        const prefix = kind === "no session" ? "wh-legacy" : "wh-current";
        const { ada, bora, cem, callId } = await groupActive(prefix);
        await calls.accept(cem, callId, {});
        const session = kind === "no session" ? undefined : await sessionOf(callId, bora);

        await deliver(participantLeft(callId, bora, session));

        expect(await snapshot(callId)).toMatchObject({
          status: "ACTIVE",
          participants: {
            [ada]: ["JOINED", ada],
            [bora]: ["LEFT", null],
            [cem]: ["JOINED", cem],
          },
        });
      },
    );

    it.each(["ringing", "active"] as const)(
      "leaves everyone and ends a %s group call when its room finishes",
      async (state) => {
        const group = await (state === "active" ? groupActive : groupRinging)(`wh-gend-${state}`);

        await deliver(roomFinished(group.callId));
        await deliver(roomFinished(group.callId));

        expect(await snapshot(group.callId)).toMatchObject({
          status: "ENDED",
          outcome: state === "active" ? "COMPLETED" : "CANCELLED",
          participants: { [group.ada]: ["LEFT", null], [group.cem]: ["MISSED", null] },
        });
        expect(await prisma.message.count({ where: { callId: group.callId } })).toBe(1);
      },
    );

    it("disconnects whoever connects without being joined on that session", async () => {
      const { ada, bora, cem, callId } = await groupActive("wh-admit");
      const earlier = await sessionOf(callId, bora);

      await deliver(participantJoined(callId, bora, earlier));
      await deliver(participantJoined(callId, ada));
      expect(removeMedia).not.toHaveBeenCalled();

      await calls.hangUp(bora, callId);
      await deliver(participantJoined(callId, bora, earlier));
      await deliver(participantJoined(callId, cem));
      await calls.join(bora, callId, {});
      await deliver(participantJoined(callId, bora, earlier));
      await calls.hangUp(ada, callId);
      await calls.hangUp(bora, callId);
      await deliver(participantJoined(callId, ada));

      expect(removeMedia.mock.calls).toEqual([
        [callId, bora],
        [callId, cem],
        [callId, bora],
        [callId, ada],
      ]);
    });

    it("keeps a private call's media rules", async () => {
      const { bora, callId } = await ringing("wh-private");

      await deliver(participantJoined(callId, bora, "anything"));
      expect(removeMedia).not.toHaveBeenCalled();

      await calls.accept(bora, callId, {});
      await deliver(participantLeft(callId, bora, "another-session"));

      expect(await snapshot(callId)).toMatchObject({ status: "ENDED", outcome: "COMPLETED" });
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

    async function waitForState(callId: string, userId: string, state: string): Promise<void> {
      for (let attempt = 0; attempt < 500; attempt += 1) {
        if ((await snapshot(callId)).participants[userId]![0] === state) {
          return;
        }
      }
      throw new Error(`participant never became ${state}`);
    }

    it.each(["its timer", "a sweep after a restart"] as const)(
      "misses the unanswered ring of an answered group call from %s",
      async (path) => {
        const restarted = path !== "its timer";
        if (!restarted) {
          bootSweeper();
        }
        const { ada, bora, cem, callId } = await groupActive(`t-${restarted ? "sweep" : "timer"}`);

        if (restarted) {
          jest.advanceTimersByTime(31_000);
          bootSweeper();
          jest.advanceTimersByTime(2_000);
        } else {
          jest.advanceTimersByTime(30_000);
        }
        await waitForState(callId, cem, "MISSED");
        await sweeper.sweepExpiredRings();
        await calls.timeout(callId);

        expect(await snapshot(callId)).toMatchObject({
          status: "ACTIVE",
          participants: {
            [ada]: ["JOINED", ada],
            [bora]: ["JOINED", bora],
            [cem]: ["MISSED", null],
          },
        });
        // The publish follows the commit that waitForState saw.
        for (let read = 0; read < 500 && notify.mock.calls.length === 0; read += 1) {
          await snapshot(callId);
        }
        expect(emittedNames()).toEqual(["call.updated"]);

        await calls.hangUp(ada, callId);
        await calls.hangUp(bora, callId);
        expect(notified().map((input) => input.userId)).toEqual([cem]);
      },
    );

    it("ends an unanswered group call as missed for everyone it rang", async () => {
      bootSweeper();
      const { bora, cem, callId } = await groupRinging("t-unanswered");
      await expire(callId);

      await calls.timeout(callId);

      expect(await snapshot(callId)).toMatchObject({ status: "ENDED", outcome: "MISSED" });
      expect(
        notified()
          .map((input) => input.userId)
          .sort(),
      ).toEqual([bora, cem].sort());
    });

    it("writes nothing for an ended call or one with nobody left ringing", async () => {
      bootSweeper();
      const answered = await groupActive("t-quiet");
      await calls.join(answered.cem, answered.callId, {});
      const over = await groupRinging("t-over");
      await calls.hangUp(over.ada, over.callId);
      await expire(answered.callId);
      await expire(over.callId);
      const before = [await stored(answered.callId), await stored(over.callId)];
      emitted.length = 0;
      notify.mockClear();

      await sweeper.sweepExpiredRings();
      await calls.timeout(answered.callId);
      await calls.timeout(over.callId);

      expect([await stored(answered.callId), await stored(over.callId)]).toEqual(before);
      expect(emitted).toEqual([]);
      expect(notify).not.toHaveBeenCalled();
    });

    it("settles an answer that races the group ring timeout", async () => {
      bootSweeper();
      for (let round = 0; round < 8; round += 1) {
        const { cem, callId } = await groupActive(`t-race${round}`);
        await expire(callId);
        notify.mockClear();

        const [accepted, timedOut] = await Promise.allSettled([
          calls.accept(cem, callId, {}),
          calls.timeout(callId),
        ]);

        expect(timedOut.status).toBe("fulfilled");
        const state = await snapshot(callId);
        expect(state.status).toBe("ACTIVE");
        expect(state.participants[cem]![0]).toBe(
          accepted.status === "fulfilled" ? "JOINED" : "MISSED",
        );
        expect(notify).toHaveBeenCalledTimes(accepted.status === "fulfilled" ? 0 : 1);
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
        deriveKey: mockDeriveKey("x".repeat(32)),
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
