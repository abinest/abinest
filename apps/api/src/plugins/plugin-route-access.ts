import { ErrorCode, type AuthUser } from "@abinest/contracts";
import { type PluginReqEmbed, type PluginReqRoom } from "@abinest/plugin-sdk-server";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { PluginEmbedsService } from "../plugin-embeds/plugin-embeds.service";
import { PrismaService } from "../prisma/prisma.service";
import {
  departureOf,
  loadReadableRoom,
  loadVisibleRoom,
  type VisibleRoom,
} from "../rooms/room-access";
import { toRoomPlugin } from "../rooms/rooms.mapper";

import { type RegisteredPluginRoute } from "./plugin-route-registry";

export interface PluginRouteRequest {
  method: string;
  query: unknown;
  body: unknown;
}

export interface PluginRouteTarget {
  room: PluginReqRoom | null;
  embed: PluginReqEmbed | null;
}

/**
 * Decides, from the host's own data, whether the caller may use a scoped plugin route.
 * The plugin is never asked, so a buggy or hostile plugin cannot widen access.
 */
@Injectable()
export class PluginRouteAccess {
  constructor(
    private readonly prisma: PrismaService,
    private readonly embeds: PluginEmbedsService,
  ) {}

  async resolve(
    route: RegisteredPluginRoute,
    user: AuthUser,
    request: PluginRouteRequest,
  ): Promise<PluginRouteTarget> {
    if (route.scope === "room") {
      const roomId = readTargetId(route, request, "roomId");
      const room = await loadVisibleRoom(this.prisma, user.userId, roomId);
      return { room: this.admit(route, room, request), embed: null };
    }
    if (route.scope === "embed") {
      const embed = await this.embeds.getForPlugin(
        route.pluginId,
        readTargetId(route, request, "embedId"),
      );
      const room = await loadReadableRoom(this.prisma, user.userId, embed.roomId);
      const departure = departureOf(room.participant);
      if (departure) {
        await this.assertRetainedRead(embed, departure.leftSequence, request);
      }
      return {
        room: this.admit(route, room, request),
        embed: { id: embed.id, kind: embed.kind, ref: embed.ref },
      };
    }
    return { room: null, embed: null };
  }

  /**
   * A departed participant may only read cards from their history. The history check comes first,
   * so a write against a later card does not confirm that it exists.
   */
  private async assertRetainedRead(
    embed: { id: string; roomId: string },
    leftSequence: number,
    request: PluginRouteRequest,
  ): Promise<void> {
    if (!(await this.embeds.isReferencedUpTo(embed.roomId, embed.id, leftSequence))) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }
    // Same assumption as for archived rooms: a plugin's GET handler does not write.
    if (request.method !== "GET") {
      throw new AppException(ErrorCode.ROOM_LEFT, { detail: "You have left this group." });
    }
  }

  private admit(
    route: RegisteredPluginRoute,
    room: VisibleRoom,
    request: PluginRouteRequest,
  ): PluginReqRoom {
    if (route.roomKinds && !route.roomKinds.includes(room.kind)) {
      throw new AppException(ErrorCode.ROOM_KIND_INVALID, {
        detail: "This action is not available in this kind of room.",
      });
    }
    const archived = room.archivedAt !== null;
    if (archived && request.method !== "GET") {
      throw new AppException(ErrorCode.ROOM_ARCHIVED, { detail: "The room is archived." });
    }
    return {
      id: room.id,
      kind: room.kind,
      archived,
      projectId: room.workspace?.projectId ?? null,
      plugin: toRoomPlugin(room),
    };
  }
}

/** `GET` and `DELETE` carry the target in the query string, everything else in the JSON body. */
function readTargetId(
  route: RegisteredPluginRoute,
  request: PluginRouteRequest,
  field: string,
): string {
  const source = route.method === "GET" || route.method === "DELETE" ? request.query : request.body;
  const value =
    typeof source === "object" && source !== null
      ? (source as Record<string, unknown>)[field]
      : undefined;
  if (typeof value !== "string" || value.length === 0) {
    throw new AppException(ErrorCode.VALIDATION_FAILED, { detail: `${field} is required.` });
  }
  return value;
}
