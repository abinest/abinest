import {
  type DisplayedPresence,
  type PresenceSelfUpdatedEvent,
  type PresenceUpdatedEvent,
  type UserAvailability,
} from "@abinest/contracts";
import { Injectable, Logger } from "@nestjs/common";
import { type Server } from "socket.io";

import { PrismaService } from "../prisma/prisma.service";

import { RealtimePublisher } from "./realtime.publisher";

export const PRESENCE_GRACE_MS = 15_000;
export const PRESENCE_SESSION_RECHECK_MS = 60_000;

interface SessionSocketData {
  userId?: string;
  sessionId?: string;
}

/**
 * Occupancy from `user:{id}` sockets + stored availability → public status for watchers.
 * Grace timers are process-local; Redis adapter makes fetchSockets cluster-aware.
 */
@Injectable()
export class PresenceService {
  private readonly logger = new Logger(PresenceService.name);
  private server: Server | null = null;
  private readonly graceTimers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly publisher: RealtimePublisher,
  ) {}

  bind(server: Server): void {
    this.server = server;
  }

  presenceChannel(userId: string): string {
    return `presence:${userId}`;
  }

  async isOccupied(userId: string): Promise<boolean> {
    if (!this.server) {
      return false;
    }
    const sockets = await this.server.in(this.publisher.userChannel(userId)).fetchSockets();
    return sockets.length > 0;
  }

  /**
   * Public status for watchers. INVISIBLE and empty occupancy both map to OFFLINE;
   * never returns INVISIBLE.
   */
  async computePublicStatus(userId: string): Promise<DisplayedPresence> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { availability: true },
    });
    if (!user || user.availability === "INVISIBLE") {
      return "OFFLINE";
    }
    if (!(await this.isOccupied(userId))) {
      return "OFFLINE";
    }
    return user.availability;
  }

  async snapshot(userIds: string[]): Promise<Record<string, DisplayedPresence>> {
    const statuses: Record<string, DisplayedPresence> = {};
    await Promise.all(
      userIds.map(async (userId) => {
        statuses[userId] = await this.computePublicStatus(userId);
      }),
    );
    return statuses;
  }

  async emitPublic(userId: string): Promise<void> {
    const status = await this.computePublicStatus(userId);
    const event: PresenceUpdatedEvent = {
      type: "presence.updated",
      userId,
      status,
    };
    this.publisher.emitPresenceUpdated(event);
  }

  async emitSelf(userId: string, availability: UserAvailability): Promise<void> {
    const event: PresenceSelfUpdatedEvent = {
      type: "presence.self.updated",
      availability,
    };
    this.publisher.emitPresenceSelfUpdated(userId, event);
  }

  /** After a successful preference write: self first, then public. */
  async afterAvailabilityChange(userId: string, availability: UserAvailability): Promise<void> {
    await this.emitSelf(userId, availability);
    await this.emitPublic(userId);
  }

  /** Occupancy became non-empty — cancel grace and publish current public status. */
  onOccupancyUp(userId: string): void {
    this.cancelGrace(userId);
    void this.emitPublic(userId).catch((error: unknown) => {
      this.logger.warn(`Failed to emit presence up for ${userId}: ${String(error)}`);
    });
  }

  /** Last socket for the user left — wait grace before OFFLINE. */
  onOccupancyDown(userId: string): void {
    this.cancelGrace(userId);
    const timer = setTimeout(() => {
      this.graceTimers.delete(userId);
      void this.finishGrace(userId).catch((error: unknown) => {
        this.logger.warn(`Failed to finish presence grace for ${userId}: ${String(error)}`);
      });
    }, PRESENCE_GRACE_MS);
    this.graceTimers.set(userId, timer);
  }

  async finishGrace(userId: string): Promise<void> {
    if (await this.isOccupied(userId)) {
      return;
    }
    await this.emitPublic(userId);
  }

  cancelGrace(userId: string): void {
    const timer = this.graceTimers.get(userId);
    if (timer) {
      clearTimeout(timer);
      this.graceTimers.delete(userId);
    }
  }

  /** Drop sockets whose data.sessionId matches a revoked session. */
  async disconnectSessions(sessionIds: string[]): Promise<void> {
    if (!this.server || sessionIds.length === 0) {
      return;
    }
    const idSet = new Set(sessionIds);
    const sockets = await this.server.fetchSockets();
    for (const socket of sockets) {
      const data = socket.data as SessionSocketData;
      if (data.sessionId && idSet.has(data.sessionId)) {
        socket.disconnect(true);
      }
    }
  }
}
