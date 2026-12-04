import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from "@nestjs/common";

import { AppConfigService } from "../config/app-config.service";
import { PrismaService } from "../prisma/prisma.service";

import { CallsService } from "./calls.service";
import { LIVEKIT_CLIENT, type LiveKitClient, mediaRoomName } from "./livekit.client";

export const RING_SWEEP_INTERVAL_MS = 2_000;
export const MEDIA_SWEEP_INTERVAL_MS = 60_000;
// Together with the interval this keeps a ghost call under 2 minutes after it was answered.
export const MEDIA_ROOM_GRACE_MS = 60_000;

/**
 * A local timer ends a ringing call on time. The database sweep covers restarts and calls started
 * by another replica; both may fire, because only one of them can end the call.
 */
@Injectable()
export class CallSweeperService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(CallSweeperService.name);
  private readonly ringTimers = new Set<ReturnType<typeof setTimeout>>();
  private ringSweep: ReturnType<typeof setInterval> | undefined;
  private sweepingRings = false;
  private mediaSweep: ReturnType<typeof setInterval> | undefined;
  private sweepingMedia = false;
  private unsubscribe: (() => void) | undefined;

  constructor(
    private readonly calls: CallsService,
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    @Inject(LIVEKIT_CLIENT) private readonly liveKit: LiveKitClient,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.config.callsConfigured) {
      return;
    }
    this.unsubscribe = this.calls.onRingStarted((callId, ringExpiresAt) =>
      this.scheduleRingTimeout(callId, ringExpiresAt),
    );
    this.ringSweep = setInterval(() => void this.sweepExpiredRings(), RING_SWEEP_INTERVAL_MS);
    this.mediaSweep = setInterval(
      () => void this.sweepMissingMediaRooms(),
      MEDIA_SWEEP_INTERVAL_MS,
    );
    // After a restart, waiting a full interval could push a ghost call past its deadline.
    void this.sweepMissingMediaRooms();
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
    clearInterval(this.ringSweep);
    clearInterval(this.mediaSweep);
    for (const timer of this.ringTimers) {
      clearTimeout(timer);
    }
    this.ringTimers.clear();
  }

  async sweepExpiredRings(): Promise<void> {
    // A slow database must not stack sweeps on top of each other.
    if (this.sweepingRings) {
      return;
    }
    this.sweepingRings = true;
    try {
      const ringExpiresAt = { lte: new Date() };
      const unanswered = await this.prisma.call.findMany({
        where: { status: "RINGING", ringExpiresAt },
        select: { id: true },
      });
      const answeredGroups = await this.prisma.call.findMany({
        where: {
          status: "ACTIVE",
          ringExpiresAt,
          room: { kind: "GROUP" },
          participants: { some: { state: "RINGING" } },
        },
        select: { id: true },
      });
      for (const { id } of [...unanswered, ...answeredGroups]) {
        await this.timeout(id);
      }
    } catch (error) {
      this.logger.error({ error }, "Sweeping expired calls failed");
    } finally {
      this.sweepingRings = false;
    }
  }

  async sweepMissingMediaRooms(): Promise<void> {
    if (this.sweepingMedia) {
      return;
    }
    this.sweepingMedia = true;
    try {
      const answered = await this.prisma.call.findMany({
        where: {
          status: "ACTIVE",
          answeredAt: { lte: new Date(Date.now() - MEDIA_ROOM_GRACE_MS) },
        },
        select: { id: true },
      });
      if (answered.length === 0) {
        return;
      }
      // A failed listing throws here, so an unreachable media server never ends a call.
      const rooms = new Set(await this.liveKit.listRoomNames());
      for (const { id } of answered) {
        if (!rooms.has(mediaRoomName(id))) {
          await this.endGhost(id);
        }
      }
    } catch (error) {
      this.logger.error({ error }, "Skipped the media room sweep");
    } finally {
      this.sweepingMedia = false;
    }
  }

  private async endGhost(callId: string): Promise<void> {
    try {
      await this.calls.mediaRoomGone(callId);
    } catch (error) {
      this.logger.error({ error, callId }, "Ending a call without a media room failed");
    }
  }

  private scheduleRingTimeout(callId: string, ringExpiresAt: Date): void {
    const timer = setTimeout(
      () => {
        this.ringTimers.delete(timer);
        void this.timeout(callId);
      },
      Math.max(0, ringExpiresAt.getTime() - Date.now()),
    );
    this.ringTimers.add(timer);
  }

  private async timeout(callId: string): Promise<void> {
    try {
      await this.calls.timeout(callId);
    } catch (error) {
      this.logger.error({ error, callId }, "Timing out a call failed");
    }
  }
}
