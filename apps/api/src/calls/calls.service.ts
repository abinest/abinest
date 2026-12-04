import {
  type AcceptCallInput,
  type AcceptCallResponse,
  type CallConnection,
  type CallLiveList,
  CALL_MISSED_NOTIFICATION_TYPE,
  type CallMissedNotificationData,
  callRoomKindSchema,
  type CallView,
  ErrorCode,
  type JoinCallInput,
  type Message,
  type StartCallResponse,
} from "@abinest/contracts";
import { Inject, Injectable, Logger } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { isUniqueViolation } from "../common/slug";
import { AppConfigService } from "../config/app-config.service";
import { type CallOutcome, type CallStatus, type Prisma } from "../generated/prisma/client";
import { NotificationService } from "../notification/notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimePublisher } from "../realtime/realtime.publisher";
import { loadVisibleRoom } from "../rooms/room-access";
import { publishSystemMessage, writeSystemMessage } from "../rooms/room-system-messages";
import { activeParticipantsInclude, groupDisplayName } from "../rooms/rooms.mapper";
import { SystemSettingsService } from "../system-settings/system-settings.service";

import { areCallsEnabled } from "./calls-enabled";
import { callViewInclude, type CallViewRow, toCallView } from "./calls.mapper";
import {
  callIdFromMediaRoom,
  LIVEKIT_CLIENT,
  type LiveKitClient,
  mediaSessionOf,
  type MediaWebhookEvent,
} from "./livekit.client";

export const CALL_RING_TIMEOUT_MS = 30_000;

const callRefSelect = {
  id: true,
  roomId: true,
  callerId: true,
  room: { select: { kind: true } },
} satisfies Prisma.CallSelect;

type CallRef = Prisma.CallGetPayload<{ select: typeof callRefSelect }>;

/** A committed change to publish. A message means the change ended the call. */
interface CallChange {
  row: CallViewRow;
  message?: Message;
  missedUserIds?: string[];
}

type EndedCall = Required<CallChange>;

interface JoinedCall {
  row: CallViewRow;
  previous: CallChange | null;
}

type LiveCallStatus = Exclude<CallStatus, "ENDED">;

interface GroupDeparture {
  callId: string;
  userId: string;
  change: CallChange | null;
}

type RingStartedListener = (callId: string, ringExpiresAt: Date) => void;

function callRecipients(view: CallView, activeUserIds: string[], removedUserId?: string): string[] {
  if (view.roomKind === "PRIVATE") {
    return view.participants.map((item) => item.user.id);
  }
  return removedUserId ? [...activeUserIds, removedUserId] : activeUserIds;
}

// A token without a session was issued before an upgrade, and its call must still be able to end.
function isCurrentSession(session: string, joinedAt: Date | null): boolean {
  return !session || (joinedAt !== null && session === mediaSessionOf(joinedAt));
}

@Injectable()
export class CallsService {
  private readonly logger = new Logger(CallsService.name);
  private readonly ringStartedListeners = new Set<RingStartedListener>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly settings: SystemSettingsService,
    @Inject(LIVEKIT_CLIENT) private readonly liveKit: LiveKitClient,
    private readonly realtime: RealtimePublisher,
    private readonly notifications: NotificationService,
  ) {}

  onRingStarted(listener: RingStartedListener): () => void {
    this.ringStartedListeners.add(listener);
    return () => {
      this.ringStartedListeners.delete(listener);
    };
  }

  async listLive(userId: string): Promise<CallLiveList> {
    if (!this.config.callsConfigured) {
      return { calls: [] };
    }
    const rows = await this.prisma.call.findMany({
      where: {
        status: { in: ["RINGING", "ACTIVE"] },
        OR: [
          { participants: { some: { userId, state: { in: ["RINGING", "JOINED"] } } } },
          { room: { kind: "GROUP", participants: { some: { userId, leftAt: null } } } },
        ],
      },
      include: callViewInclude,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return { calls: rows.map(toCallView) };
  }

  async start(userId: string, roomId: string): Promise<StartCallResponse> {
    this.assertAvailable(areCallsEnabled(this.config, this.settings));
    const room = await loadVisibleRoom(this.prisma, userId, roomId);
    if (room.kind !== "PRIVATE" && room.kind !== "GROUP") {
      throw new AppException(ErrorCode.ROOM_KIND_INVALID, {
        detail: "Calls are only available in private and group rooms.",
      });
    }
    const others = await this.prisma.roomParticipant.findMany({
      where: { roomId, userId: { not: userId }, leftAt: null },
      select: { userId: true },
    });
    if (others.length === 0) {
      throw new AppException(ErrorCode.USER_NOT_FOUND, {
        detail: "There is nobody to call in this room.",
      });
    }

    const row = await this.createRingingCall(
      roomId,
      userId,
      others.map((other) => other.userId),
    );
    for (const listener of this.ringStartedListeners) {
      listener(row.id, row.ringExpiresAt);
    }
    const view = toCallView(row);
    await this.publishUpdated(view);
    return {
      call: view,
      connection: await this.createConnection(row, userId),
    };
  }

  async accept(
    userId: string,
    callId: string,
    input: AcceptCallInput,
  ): Promise<AcceptCallResponse> {
    this.assertAvailable(this.config.callsConfigured);
    const call = await this.loadOwnCall(userId, callId);
    if (call.participantState !== "RINGING") {
      throw this.notRinging();
    }

    const joined = await this.prisma.$transaction((tx) =>
      call.room.kind === "GROUP"
        ? this.joinGroupCall(tx, userId, call, { ...input, answering: true })
        : this.answerPrivateCall(tx, userId, call, input),
    );
    return this.connect(userId, joined);
  }

  async join(userId: string, callId: string, input: JoinCallInput): Promise<AcceptCallResponse> {
    this.assertAvailable(this.config.callsConfigured);
    const call = await this.prisma.call.findUnique({
      where: { id: callId },
      select: callRefSelect,
    });
    if (!call) {
      throw this.notFound();
    }
    if (call.room.kind !== "GROUP") {
      await this.loadOwnCall(userId, callId);
      throw new AppException(ErrorCode.ROOM_KIND_INVALID, {
        detail: "Only group calls can be joined.",
      });
    }

    const joined = await this.prisma.$transaction((tx) =>
      this.joinGroupCall(tx, userId, call, { ...input, answering: false }),
    );
    return this.connect(userId, joined);
  }

  async decline(userId: string, callId: string): Promise<CallView> {
    this.assertAvailable(this.config.callsConfigured);
    const call = await this.loadOwnCall(userId, callId);
    if (call.participantState !== "RINGING") {
      throw this.notRinging();
    }

    const change = await this.prisma.$transaction(async (tx) => {
      if (call.room.kind === "GROUP") {
        return this.declineGroupCall(tx, userId, call);
      }
      const result = await this.endCall(tx, call, "RINGING", "DECLINED", userId);
      if (!result) {
        throw this.notRinging();
      }
      return result;
    });
    await this.publish(change);
    return toCallView(change.row);
  }

  async hangUp(userId: string, callId: string): Promise<CallView> {
    this.assertAvailable(this.config.callsConfigured);
    const call = await this.loadOwnCall(userId, callId);
    if (call.status !== "ENDED" && call.participantState !== "JOINED") {
      throw new AppException(ErrorCode.CALL_NOT_JOINED, { detail: "You are not in this call." });
    }

    const { row, change } = await this.prisma.$transaction(async (tx) => {
      const result = await this.leaveCall(tx, userId, call);
      return { row: result?.row ?? (await this.readCall(tx, call.id)), change: result };
    });
    await this.publish(change);
    return toCallView(row);
  }

  async timeout(callId: string): Promise<void> {
    const call = await this.prisma.call.findUnique({
      where: { id: callId },
      select: { ...callRefSelect, ringExpiresAt: true },
    });
    if (!call || call.ringExpiresAt.getTime() > Date.now()) {
      return;
    }
    const change = await this.prisma.$transaction(
      async (tx) =>
        (await this.endCall(tx, call, "RINGING", "MISSED")) ??
        (call.room.kind === "GROUP" ? await this.missRingingParticipants(tx, call.id) : null),
    );
    await this.publish(change);
  }

  async lockRoomCall(tx: Prisma.TransactionClient, roomId: string): Promise<void> {
    const call = await this.findRoomCall(tx, roomId);
    if (call) {
      await this.lockLiveCall(tx, call.id);
    }
  }

  // Returned for a live call even if the user was not in it: a media connection can outlive that.
  async leaveGroupCall(
    tx: Prisma.TransactionClient,
    roomId: string,
    userId: string,
  ): Promise<GroupDeparture | null> {
    // Looked up again because a call can start after lockRoomCall ran.
    const call = await this.findRoomCall(tx, roomId);
    const status = call ? await this.lockLiveCall(tx, call.id) : null;
    if (!call || !status) {
      return null;
    }
    const left = await tx.callParticipant.updateMany({
      where: { callId: call.id, userId, state: { in: ["JOINED", "RINGING"] } },
      data: { state: "LEFT", leftAt: new Date(), liveUserId: null },
    });
    const change =
      left.count === 0
        ? null
        : ((await this.settle(tx, call, status)) ?? { row: await this.readCall(tx, call.id) });
    return { callId: call.id, userId, change };
  }

  /** Call only after the group change has committed. */
  async publishGroupDeparture(departure: GroupDeparture | null): Promise<void> {
    if (!departure) {
      return;
    }
    const { callId, userId, change } = departure;
    await this.publish(change, userId);
    try {
      await this.liveKit.removeParticipant(callId, userId);
    } catch (error) {
      this.logger.error({ error, callId, userId }, "Disconnecting a departed member failed");
    }
  }

  /** Only an active call: a ringing one may not have a media room yet. */
  async mediaRoomGone(callId: string): Promise<void> {
    const call = await this.prisma.call.findUnique({
      where: { id: callId },
      select: callRefSelect,
    });
    if (!call) {
      return;
    }
    const ended = await this.prisma.$transaction((tx) =>
      this.endCall(tx, call, "ACTIVE", "COMPLETED"),
    );
    await this.publish(ended);
  }

  async handleMediaEvent(event: MediaWebhookEvent): Promise<void> {
    const callId = callIdFromMediaRoom(event.room?.name ?? "");
    if (!callId) {
      return;
    }
    const { participant } = event;
    if (event.event === "participant_left" && participant) {
      await this.mediaLeft(callId, participant.identity, participant.metadata);
    } else if (event.event === "participant_joined" && participant) {
      await this.mediaJoined(callId, participant.identity, participant.metadata);
    } else if (event.event === "room_finished") {
      await this.mediaRoomFinished(callId);
    }
  }

  private async mediaLeft(callId: string, userId: string, session: string): Promise<void> {
    const call = await this.readMediaCall(callId, userId);
    const participant = call?.participants.at(0);
    if (!call || participant?.state !== "JOINED") {
      return;
    }
    if (call.room.kind !== "GROUP") {
      await this.hangUpCall(call);
      return;
    }
    if (!isCurrentSession(session, participant.joinedAt)) {
      return;
    }
    const change = await this.prisma.$transaction((tx) =>
      this.leaveCall(tx, userId, call, participant.joinedAt),
    );
    await this.publish(change);
  }

  // A removed participant can reconnect with a token they still hold.
  private async mediaJoined(callId: string, userId: string, session: string): Promise<void> {
    const call = await this.readMediaCall(callId, userId);
    if (call?.room.kind !== "GROUP") {
      return;
    }
    const participant = call.participants.at(0);
    if (participant?.state !== "JOINED" || !isCurrentSession(session, participant.joinedAt)) {
      await this.liveKit.removeParticipant(callId, userId);
    }
  }

  private readMediaCall(callId: string, userId: string) {
    return this.prisma.call.findUnique({
      where: { id: callId },
      select: {
        ...callRefSelect,
        participants: { where: { userId }, select: { state: true, joinedAt: true } },
      },
    });
  }

  private async mediaRoomFinished(callId: string): Promise<void> {
    const call = await this.prisma.call.findUnique({
      where: { id: callId },
      select: callRefSelect,
    });
    if (call) {
      await this.hangUpCall(call);
    }
  }

  private async hangUpCall(call: CallRef): Promise<void> {
    const ended = await this.prisma.$transaction((tx) => this.endByHangUp(tx, call));
    await this.publish(ended);
  }

  private findRoomCall(tx: Prisma.TransactionClient, roomId: string): Promise<CallRef | null> {
    return tx.call.findUnique({ where: { liveRoomId: roomId }, select: callRefSelect });
  }

  // Unique live columns, not a prior read, hold both "one call" rules across replicas.
  // Each is claimed by its own insert, which is how the two conflicts are told apart.
  private createRingingCall(
    roomId: string,
    callerId: string,
    calleeIds: string[],
  ): Promise<CallViewRow> {
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const call = await this.claim(
        tx.call.create({
          data: {
            roomId,
            callerId,
            liveRoomId: roomId,
            ringExpiresAt: new Date(now.getTime() + CALL_RING_TIMEOUT_MS),
            createdAt: now,
          },
          select: { id: true },
        }),
        ErrorCode.CALL_IN_PROGRESS,
        "This room already has a call.",
      );
      await this.claim(
        tx.callParticipant.create({
          data: {
            callId: call.id,
            userId: callerId,
            state: "JOINED",
            liveUserId: callerId,
            joinedAt: now,
          },
        }),
        ErrorCode.CALL_BUSY,
        "You are already in a call.",
      );
      await tx.callParticipant.createMany({
        data: calleeIds.map((userId) => ({ callId: call.id, userId, state: "RINGING" as const })),
      });
      return this.readCall(tx, call.id);
    });
  }

  private async answerPrivateCall(
    tx: Prisma.TransactionClient,
    userId: string,
    call: CallRef,
    input: AcceptCallInput,
  ): Promise<JoinedCall> {
    const now = new Date();
    // The conditional write is what makes the first accept win across replicas.
    const claimed = await tx.call.updateMany({
      where: { id: call.id, status: "RINGING" },
      data: { status: "ACTIVE", answeredAt: now },
    });
    if (claimed.count === 0) {
      throw this.notRinging();
    }

    const current = await tx.callParticipant.findUnique({
      where: { liveUserId: userId },
      select: { call: { select: callRefSelect } },
    });
    if (current && !input.endActive) {
      throw this.busy();
    }
    const previous = current ? await this.leaveCall(tx, userId, current.call) : null;

    await this.claim(
      tx.callParticipant.update({
        where: { callId_userId: { callId: call.id, userId } },
        data: { state: "JOINED", liveUserId: userId, joinedAt: now },
      }),
      ErrorCode.CALL_BUSY,
      "You are already in a call.",
    );
    return { row: await this.readCall(tx, call.id), previous };
  }

  // Membership is read after the lock, so a concurrent group removal either is seen here or
  // finds the joined participant once this commits.
  private async joinGroupCall(
    tx: Prisma.TransactionClient,
    userId: string,
    call: CallRef,
    { endActive, answering }: { endActive?: boolean; answering: boolean },
  ): Promise<JoinedCall> {
    const status = await this.lockLiveCall(tx, call.id);
    const key = { callId_userId: { callId: call.id, userId } };
    if (answering) {
      const participant = await tx.callParticipant.findUnique({
        where: key,
        select: { state: true },
      });
      if (participant?.state !== "RINGING") {
        throw this.notRinging();
      }
    }
    const member = await tx.roomParticipant.findFirst({
      where: { roomId: call.roomId, userId, leftAt: null },
      select: { id: true },
    });
    if (!member) {
      throw this.notFound();
    }
    if (!status) {
      throw new AppException(ErrorCode.CALL_ENDED, { detail: "The call has ended." });
    }

    const current = await tx.callParticipant.findUnique({
      where: { liveUserId: userId },
      select: { call: { select: callRefSelect } },
    });
    if (current && (current.call.id === call.id || !endActive)) {
      throw this.busy();
    }
    const previous = current ? await this.leaveCall(tx, userId, current.call) : null;

    const now = new Date();
    const joined = { state: "JOINED" as const, liveUserId: userId, joinedAt: now, leftAt: null };
    await this.claim(
      tx.callParticipant.upsert({
        where: key,
        create: { callId: call.id, userId, ...joined },
        update: joined,
      }),
      ErrorCode.CALL_BUSY,
      "You are already in a call.",
    );
    if (status === "RINGING") {
      await tx.call.update({
        where: { id: call.id },
        data: { status: "ACTIVE", answeredAt: now },
      });
    }
    return { row: await this.readCall(tx, call.id), previous };
  }

  private async declineGroupCall(
    tx: Prisma.TransactionClient,
    userId: string,
    call: CallRef,
  ): Promise<CallChange> {
    const status = await this.lockLiveCall(tx, call.id);
    const declined = await tx.callParticipant.updateMany({
      where: { callId: call.id, userId, state: "RINGING" },
      data: { state: "DECLINED" },
    });
    if (!status || declined.count === 0) {
      throw this.notRinging();
    }
    return (await this.settle(tx, call, status)) ?? { row: await this.readCall(tx, call.id) };
  }

  /** `joinedAt` limits the leave to that join, so a rejoin that commits first is not undone. */
  private async leaveCall(
    tx: Prisma.TransactionClient,
    userId: string,
    call: CallRef,
    joinedAt?: Date | null,
  ): Promise<CallChange | null> {
    if (call.room.kind !== "GROUP") {
      return this.endByHangUp(tx, call);
    }
    const status = await this.lockLiveCall(tx, call.id);
    if (!status) {
      return null;
    }
    const left = await tx.callParticipant.updateMany({
      where: { callId: call.id, userId, state: "JOINED", ...(joinedAt ? { joinedAt } : {}) },
      data: { state: "LEFT", leftAt: new Date(), liveUserId: null },
    });
    if (left.count === 0) {
      return null;
    }
    return (await this.settle(tx, call, status)) ?? { row: await this.readCall(tx, call.id) };
  }

  // Most group transitions change only participants, so writing the call row is what orders them.
  // Ended calls are excluded to leave their rows untouched.
  private async lockLiveCall(
    tx: Prisma.TransactionClient,
    callId: string,
  ): Promise<LiveCallStatus | null> {
    const locked = await tx.call.updateMany({
      where: { id: callId, status: { not: "ENDED" } },
      data: { updatedAt: new Date() },
    });
    if (locked.count === 0) {
      return null;
    }
    // A waiting update carries a time from before the wait, which would take the version backwards.
    const { status } = await tx.call.update({
      where: { id: callId },
      data: { updatedAt: new Date() },
      select: { status: true },
    });
    return status === "ENDED" ? null : status;
  }

  // Only safe under lockLiveCall: otherwise two leavers can each still see the other joined.
  private async settle(
    tx: Prisma.TransactionClient,
    call: CallRef,
    status: LiveCallStatus,
  ): Promise<EndedCall | null> {
    const remaining = await tx.callParticipant.findMany({
      where: { callId: call.id, state: { in: ["JOINED", "RINGING"] } },
      select: { state: true },
    });
    if (!remaining.some((item) => item.state === "JOINED")) {
      return this.endCall(tx, call, status, status === "ACTIVE" ? "COMPLETED" : "CANCELLED");
    }
    if (status === "RINGING" && !remaining.some((item) => item.state === "RINGING")) {
      return this.endCall(tx, call, status, "DECLINED");
    }
    return null;
  }

  private async missRingingParticipants(
    tx: Prisma.TransactionClient,
    callId: string,
  ): Promise<CallChange | null> {
    // Checked before the lock so that a call with nobody left ringing is not written at all.
    const ringing = await tx.callParticipant.count({ where: { callId, state: "RINGING" } });
    if (ringing === 0 || !(await this.lockLiveCall(tx, callId))) {
      return null;
    }
    const missedUserIds = await this.markRingingMissed(tx, callId);
    return { row: await this.readCall(tx, callId), missedUserIds };
  }

  private async markRingingMissed(tx: Prisma.TransactionClient, callId: string): Promise<string[]> {
    const missed = await tx.callParticipant.updateManyAndReturn({
      where: { callId, state: "RINGING" },
      data: { state: "MISSED" },
      select: { userId: true },
    });
    return missed.map((item) => item.userId);
  }

  /** A missing call and someone else's call are indistinguishable to the caller. */
  private async loadOwnCall(userId: string, callId: string) {
    const participant = await this.prisma.callParticipant.findUnique({
      where: { callId_userId: { callId, userId } },
      select: {
        state: true,
        call: { select: { ...callRefSelect, status: true } },
      },
    });
    if (!participant) {
      throw this.notFound();
    }
    return { ...participant.call, participantState: participant.state };
  }

  private readCall(tx: Prisma.TransactionClient, callId: string): Promise<CallViewRow> {
    return tx.call.findUniqueOrThrow({ where: { id: callId }, include: callViewInclude });
  }

  // An accept can commit while this waits for the row lock, so both states are tried in order
  // instead of trusting an earlier read.
  private async endByHangUp(
    tx: Prisma.TransactionClient,
    call: CallRef,
  ): Promise<EndedCall | null> {
    return (
      (await this.endCall(tx, call, "RINGING", "CANCELLED")) ??
      (await this.endCall(tx, call, "ACTIVE", "COMPLETED"))
    );
  }

  /** Returns null, having written nothing, when the call is no longer in the expected status. */
  private async endCall(
    tx: Prisma.TransactionClient,
    call: CallRef,
    from: CallStatus,
    outcome: CallOutcome,
    declinedById?: string,
  ): Promise<EndedCall | null> {
    const now = new Date();
    const claimed = await tx.call.updateMany({
      where: { id: call.id, status: from },
      data: { status: "ENDED", outcome, endedAt: now, liveRoomId: null },
    });
    if (claimed.count === 0) {
      return null;
    }
    if (declinedById) {
      await tx.callParticipant.update({
        where: { callId_userId: { callId: call.id, userId: declinedById } },
        data: { state: "DECLINED" },
      });
    }
    await tx.callParticipant.updateMany({
      where: { callId: call.id, state: "JOINED" },
      data: { state: "LEFT", leftAt: now, liveUserId: null },
    });
    const missedUserIds = await this.markRingingMissed(tx, call.id);
    // The call row is already ENDED here, so the message carries its final summary.
    const message = await writeSystemMessage(tx, {
      roomId: call.roomId,
      roomKind: call.room.kind,
      authorId: call.callerId,
      event: "CALL",
      callId: call.id,
    });
    await tx.roomParticipant.updateMany({
      where: { roomId: call.roomId, leftAt: null, hiddenAt: { not: null } },
      data: { hiddenAt: null },
    });
    return { row: await this.readCall(tx, call.id), message, missedUserIds };
  }

  // The call has already committed, so nothing here may fail the request: an accept with
  // endActive would otherwise lose the media connection for the call it just joined.
  private async publishEnded(
    row: CallViewRow,
    message: Message,
    removedUserId?: string,
  ): Promise<void> {
    try {
      const view = toCallView(row);
      const activeUserIds = await this.activeRoomUserIds(row.roomId);
      this.realtime.emitCallUpdated(view, callRecipients(view, activeUserIds, removedUserId));
      this.realtime.emitDirectoryChanged(activeUserIds, row.roomId);
      await publishSystemMessage(this.prisma, this.realtime, message);
    } catch (error) {
      this.logger.error({ error, callId: row.id }, "Publishing an ended call failed");
    }
  }

  private async connect(
    userId: string,
    { row, previous }: JoinedCall,
  ): Promise<AcceptCallResponse> {
    await this.publish(previous);
    const view = toCallView(row);
    await this.publishUpdated(view);
    return {
      call: view,
      connection: await this.createConnection(row, userId),
    };
  }

  private createConnection(row: CallViewRow, userId: string): Promise<CallConnection> {
    const joinedAt = row.participants.find((item) => item.userId === userId)?.joinedAt;
    if (!joinedAt) {
      throw new AppException(ErrorCode.INTERNAL_ERROR, { detail: "The join has no start time." });
    }
    return this.liveKit.createConnection(row.id, userId, joinedAt);
  }

  private async publish(change: CallChange | null, removedUserId?: string): Promise<void> {
    if (!change) {
      return;
    }
    const { row, message, missedUserIds = [] } = change;
    if (message) {
      await this.publishEnded(row, message, removedUserId);
    } else {
      await this.publishUpdated(toCallView(row), removedUserId);
    }
    await this.notifyMissed(row, missedUserIds);
  }

  private async publishUpdated(view: CallView, removedUserId?: string): Promise<void> {
    try {
      const activeUserIds =
        view.roomKind === "GROUP" ? await this.activeRoomUserIds(view.roomId) : [];
      this.realtime.emitCallUpdated(view, callRecipients(view, activeUserIds, removedUserId));
    } catch (error) {
      this.logger.error({ error, callId: view.id }, "Publishing a call update failed");
    }
  }

  private async activeRoomUserIds(roomId: string): Promise<string[]> {
    const rows = await this.prisma.roomParticipant.findMany({
      where: { roomId, leftAt: null },
      select: { userId: true },
    });
    return rows.map((row) => row.userId);
  }

  private async notifyMissed(row: CallViewRow, userIds: string[]): Promise<void> {
    const caller = row.participants.find((item) => item.userId === row.callerId)?.user;
    if (userIds.length === 0 || !caller) {
      return;
    }
    const trimmed = caller.name?.trim() ?? "";
    const callerName = trimmed.length > 0 ? trimmed : null;
    const label = callerName ?? caller.email;
    const roomKind = callRoomKindSchema.parse(row.room.kind);
    const group = roomKind === "GROUP" ? await this.readGroupNaming(row) : null;
    for (const userId of userIds) {
      const roomName = group ? groupDisplayName(group.name, group.participants, userId) : null;
      const from = roomName ? `${label} in ${roomName}` : label;
      const data: CallMissedNotificationData = {
        callId: row.id,
        roomId: row.roomId,
        roomKind,
        roomName,
        callerId: row.callerId,
        callerName,
        callerEmail: caller.email,
      };
      try {
        await this.notifications.notify({
          userId,
          type: CALL_MISSED_NOTIFICATION_TYPE,
          title: `Missed call from ${from}`.slice(0, 200),
          body: `You missed a call from ${from}.`,
          data,
        });
      } catch (error) {
        this.logger.error({ error, callId: row.id }, "Missed call notification failed");
      }
    }
  }

  // A failed lookup still lets the notification go out, without the group's name.
  private async readGroupNaming(row: CallViewRow) {
    try {
      return await this.prisma.room.findUnique({
        where: { id: row.roomId },
        select: { name: true, participants: activeParticipantsInclude },
      });
    } catch (error) {
      this.logger.error({ error, callId: row.id }, "Naming a missed group call failed");
      return null;
    }
  }

  private async claim<T>(insert: Promise<T>, code: ErrorCode, detail: string): Promise<T> {
    try {
      return await insert;
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppException(code, { detail });
      }
      throw error;
    }
  }

  private notFound(): AppException {
    return new AppException(ErrorCode.CALL_NOT_FOUND, { detail: "Call not found." });
  }

  private notRinging(): AppException {
    return new AppException(ErrorCode.CALL_NOT_RINGING, { detail: "The call is not ringing." });
  }

  private busy(): AppException {
    return new AppException(ErrorCode.CALL_BUSY, { detail: "You are already in a call." });
  }

  private assertAvailable(available: boolean): void {
    if (!available) {
      throw new AppException(ErrorCode.CALLS_DISABLED, { detail: "Calls are not enabled." });
    }
  }
}
