import { ErrorCode, pluginEventSchema } from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimePublisher } from "../realtime/realtime.publisher";

export interface PublishPluginRoomEventInput {
  roomId: string;
  event: string;
  data: Record<string, unknown>;
}

@Injectable()
export class PluginRoomEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimePublisher,
  ) {}

  /** The host keeps no copy: the plugin stores its own state and republishes on change. */
  async publish(pluginId: string, input: PublishPluginRoomEventInput): Promise<void> {
    const parsed = pluginEventSchema.safeParse({
      type: "plugin.event",
      roomId: input.roomId,
      pluginId,
      event: input.event,
      data: input.data,
    });
    if (!parsed.success) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail:
          "Plugin event needs a room id, a dot-separated lowercase event name of at most 64 characters and data as a JSON object of at most 4096 bytes.",
      });
    }

    const room = await this.prisma.room.findUnique({
      where: { id: parsed.data.roomId },
      select: { kind: true, pluginId: true },
    });
    if (!room) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }
    if (room.kind !== "PLUGIN") {
      throw new AppException(ErrorCode.ROOM_KIND_INVALID, {
        detail: "Plugin events are only available in plugin rooms.",
      });
    }
    // Same answer as a missing room, so a plugin cannot probe which rooms other plugins own.
    if (room.pluginId !== pluginId) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }

    this.realtime.emitPluginEvent(parsed.data);
  }
}
