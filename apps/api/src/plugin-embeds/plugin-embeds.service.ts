import {
  EMBED_KIND_PATTERN,
  EMBED_REF_PATTERN,
  embedDataSchema,
  ErrorCode,
  extractInlineTokens,
  type MessageEmbed,
  serializeInlineToken,
} from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { AppException } from "../common/errors/app.exception";
import { type Prisma } from "../generated/prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { RealtimePublisher } from "../realtime/realtime.publisher";

export interface CreatePluginEmbedInput {
  roomId: string;
  kind: string;
  ref: string;
}

/** Reads only the embed table, so a plain client or a transaction client both fit. */
type EmbedReader = Pick<Prisma.TransactionClient, "pluginEmbed">;

export interface EmbedMessageRef {
  id: string;
  roomId: string;
  body: string;
}

/** Distinct embed ids from `<plugin:id>` tokens outside code, in order of first appearance. */
export function pluginEmbedIds(body: string): string[] {
  const ids = new Set<string>();
  for (const token of extractInlineTokens(body)) {
    if (token.kind === "plugin") {
      ids.add(token.id);
    }
  }
  return [...ids];
}

/** Embed id → kind, the label source for `[kind]` in text previews. */
export function embedKindMap(embeds: readonly MessageEmbed[]): Record<string, string> {
  return Object.fromEntries(embeds.map((embed) => [embed.id, embed.kind]));
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

@Injectable()
export class PluginEmbedsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimePublisher,
  ) {}

  /** Registers a card for a room on behalf of a plugin and returns the host embed id. */
  async create(pluginId: string, input: CreatePluginEmbedInput): Promise<{ id: string }> {
    if (!EMBED_KIND_PATTERN.test(input.kind) || !EMBED_REF_PATTERN.test(input.ref)) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Embed kind or ref is invalid.",
      });
    }

    const room = await this.prisma.room.findUnique({
      where: { id: input.roomId },
      select: { kind: true, archivedAt: true },
    });
    if (!room) {
      throw new AppException(ErrorCode.ROOM_NOT_FOUND, { detail: "Room not found." });
    }
    if (room.kind !== "CHAT" && room.kind !== "GROUP") {
      throw new AppException(ErrorCode.ROOM_KIND_INVALID, {
        detail: "Plugin embeds are only available in chat or group rooms.",
      });
    }
    if (room.archivedAt !== null) {
      throw new AppException(ErrorCode.ROOM_ARCHIVED, {
        detail: "Archived rooms do not accept new embeds.",
      });
    }

    try {
      const created = await this.prisma.pluginEmbed.create({
        data: { pluginId, kind: input.kind, ref: input.ref, roomId: input.roomId },
        select: { id: true },
      });
      return { id: created.id };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppException(ErrorCode.CONFLICT, {
          detail: "This plugin already has an embed with that kind and ref.",
        });
      }
      throw error;
    }
  }

  /** One of the plugin's own embeds by host id; another plugin's embed counts as missing. */
  async getForPlugin(
    pluginId: string,
    embedId: string,
  ): Promise<{ id: string; kind: string; ref: string; roomId: string }> {
    const embed = await this.prisma.pluginEmbed.findUnique({ where: { id: embedId } });
    if (embed?.pluginId !== pluginId) {
      throw new AppException(ErrorCode.EMBED_NOT_FOUND, { detail: "Embed not found." });
    }
    return { id: embed.id, kind: embed.kind, ref: embed.ref, roomId: embed.roomId };
  }

  async isReferencedUpTo(roomId: string, embedId: string, maxSequence: number): Promise<boolean> {
    const candidates = await this.prisma.message.findMany({
      where: {
        roomId,
        // A rename message keeps the new name as its body, and tokens there never become cards.
        kind: "USER",
        sequence: { lte: maxSequence },
        body: { contains: serializeInlineToken("plugin", embedId) },
      },
      select: { body: true },
    });
    return candidates.some((message) => pluginEmbedIds(message.body).includes(embedId));
  }

  /**
   * Sends live data for one of the plugin's embeds to everyone subscribed to its room.
   * The host keeps no copy: the plugin stores its own state and republishes on change.
   */
  async publish(pluginId: string, kind: string, ref: string, data: unknown): Promise<void> {
    const parsed = embedDataSchema.safeParse(data);
    if (!parsed.success) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, {
        detail: "Embed data must be a JSON object of at most 4096 bytes.",
      });
    }

    const embed = await this.prisma.pluginEmbed.findUnique({
      where: { pluginId_kind_ref: { pluginId, kind, ref } },
      select: { id: true, roomId: true },
    });
    if (!embed) {
      throw new AppException(ErrorCode.EMBED_NOT_FOUND, { detail: "Embed not found." });
    }

    this.realtime.emitPluginEmbedUpdated({
      type: "plugin.embed.updated",
      roomId: embed.roomId,
      embedId: embed.id,
      pluginId,
      kind,
      data: parsed.data,
    });
  }

  /**
   * Rejects a body whose plugin tokens point at an unknown embed or one from another room.
   * Takes the caller's client so it can run inside the write transaction.
   */
  async assertBodyEmbeds(db: EmbedReader, roomId: string, body: string): Promise<void> {
    const ids = pluginEmbedIds(body);
    if (ids.length === 0) {
      return;
    }
    const rows = await db.pluginEmbed.findMany({
      where: { id: { in: ids } },
      select: { id: true, roomId: true },
    });
    const inRoom = new Set(rows.filter((row) => row.roomId === roomId).map((row) => row.id));
    if (ids.some((id) => !inRoom.has(id))) {
      throw new AppException(ErrorCode.EMBED_INVALID, {
        detail: "A card in this message does not belong to this room.",
      });
    }
  }

  /**
   * Embeds for a page of messages with one query. Each message gets the cards its body
   * references in order of first appearance; a card from another room is dropped.
   */
  async loadForMessages(
    messages: readonly EmbedMessageRef[],
    db: EmbedReader = this.prisma,
  ): Promise<Map<string, MessageEmbed[]>> {
    const wanted = new Map(messages.map((message) => [message.id, pluginEmbedIds(message.body)]));
    const allIds = [...new Set([...wanted.values()].flat())];
    const result = new Map<string, MessageEmbed[]>(messages.map((message) => [message.id, []]));
    if (allIds.length === 0) {
      return result;
    }

    const rows = await db.pluginEmbed.findMany({
      where: { id: { in: allIds } },
      select: { id: true, pluginId: true, kind: true, ref: true, roomId: true },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    for (const message of messages) {
      const embeds: MessageEmbed[] = [];
      for (const id of wanted.get(message.id) ?? []) {
        const row = byId.get(id);
        if (row?.roomId === message.roomId) {
          embeds.push({ id: row.id, pluginId: row.pluginId, kind: row.kind, ref: row.ref });
        }
      }
      result.set(message.id, embeds);
    }
    return result;
  }
}
