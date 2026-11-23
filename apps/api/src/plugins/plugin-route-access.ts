import { ErrorCode, type AuthUser } from "@abinest/contracts";
import { type PluginReqEmbed, type PluginReqRoom } from "@abinest/plugin-sdk-server";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { PluginEmbedsService } from "../plugin-embeds/plugin-embeds.service";
import { PrismaService } from "../prisma/prisma.service";
import { loadVisibleRoom } from "../rooms/room-access";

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
      const room = await this.authorizeRoom(
        route,
        user,
        readTargetId(route, request, "roomId"),
        request,
      );
      return { room, embed: null };
    }
    if (route.scope === "embed") {
      const embed = await this.embeds.getForPlugin(
        route.pluginId,
        readTargetId(route, request, "embedId"),
      );
      const room = await this.authorizeRoom(route, user, embed.roomId, request);
      return { room, embed: { id: embed.id, kind: embed.kind, ref: embed.ref } };
    }
    return { room: null, embed: null };
  }

  private async authorizeRoom(
    route: RegisteredPluginRoute,
    user: AuthUser,
    roomId: string,
    request: PluginRouteRequest,
  ): Promise<PluginReqRoom> {
    const room = await loadVisibleRoom(this.prisma, user.userId, roomId);
    if (route.roomKinds && !route.roomKinds.includes(room.kind)) {
      throw new AppException(ErrorCode.ROOM_KIND_INVALID, {
        detail: "This action is not available in this kind of room.",
      });
    }
    const archived = room.archivedAt !== null;
    if (archived && request.method !== "GET") {
      throw new AppException(ErrorCode.ROOM_ARCHIVED, { detail: "The room is archived." });
    }
    return { id: room.id, kind: room.kind, archived };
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
