import {
  messagePreview,
  SEARCH_MIN_QUERY_LENGTH,
  type GlobalSearchQuery,
  type GlobalSearchResponse,
  type SearchFileItem,
  type SearchMessageItem,
  type SearchPersonItem,
  type SearchRoomItem,
} from "@abinest/contracts";
import { Injectable } from "@nestjs/common";

import { AppConfigService } from "../config/app-config.service";
import { type RoomKind } from "../generated/prisma/client";
import { mentionLabel } from "../messages/messages.mapper";
import { embedKindMap, PluginEmbedsService } from "../plugin-embeds/plugin-embeds.service";
import { PrismaService } from "../prisma/prisma.service";
import { activeParticipantsInclude, groupDisplayName, toRoomPlugin } from "../rooms/rooms.mapper";

import {
  decodeSearchCursor,
  encodeSearchCursor,
  type FilesSearchCursor,
  type MessagesSearchCursor,
  type PeopleSearchCursor,
  type RoomsSearchCursor,
} from "./search-cursor";

/** Minimum trigram similarity to include a hit (below default `%` threshold for short tokens). */
const MIN_SIMILARITY = 0.1;

interface PersonRow {
  id: string;
  email: string;
  name: string | null;
  avatarUpdatedAt: Date | null;
  score: number;
}

interface RoomRow {
  id: string;
  name: string;
  kind: RoomKind;
  archivedAt: Date | null;
  pluginId: string | null;
  pluginRoomType: string | null;
  score: number;
}

interface RoomContextRow {
  roomId: string;
  roomName: string | null;
  roomKind: RoomKind;
}

interface FileRow {
  id: string;
  originalName: string;
  messageId: string;
  body: string;
  title: string | null;
  parentId: string | null;
  parentTitle: string | null;
  roomId: string;
  roomName: string | null;
  roomKind: RoomKind;
  score: number;
}

interface MessageRow {
  id: string;
  roomId: string;
  parentId: string | null;
  title: string | null;
  body: string;
  createdAt: Date;
  score: number;
  roomName: string | null;
  roomKind: RoomKind;
  authorId: string;
  authorEmail: string;
  authorName: string | null;
  authorAvatarUpdatedAt: Date | null;
}

interface PrivatePeerRoomRow {
  room: {
    id: string;
    updatedAt: Date;
    participants: { userId: string }[];
  };
}

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly embeds: PluginEmbedsService,
  ) {}

  async search(callerId: string, query: GlobalSearchQuery): Promise<GlobalSearchResponse> {
    const q = query.q.trim();
    if (q.length < SEARCH_MIN_QUERY_LENGTH) {
      return emptyResponse();
    }

    const [people, rooms, messages, files] = await Promise.all([
      this.searchPeople(callerId, q, query.peopleLimit, query.peopleCursor),
      this.searchRooms(callerId, q, query.roomsLimit, query.roomsCursor),
      this.searchMessages(callerId, q, query.messagesLimit, query.messagesCursor),
      this.searchFiles(callerId, q, query.filesLimit, query.filesCursor),
    ]);

    return { people, rooms, messages, files };
  }

  private async searchPeople(
    callerId: string,
    q: string,
    limit: number,
    cursorRaw: string | undefined,
  ): Promise<GlobalSearchResponse["people"]> {
    if (limit <= 0) {
      return { items: [], nextCursor: null };
    }

    const cursor = decodeSearchCursor(
      this.config.deriveKey("search-cursor"),
      cursorRaw,
      "people",
      q,
    ) as PeopleSearchCursor | null;
    if (cursorRaw && !cursor) {
      return { items: [], nextCursor: null };
    }

    const take = limit + 1;
    const rows = cursor
      ? await this.prisma.$queryRaw<PersonRow[]>`
          SELECT
            u.id,
            u.email,
            u.name,
            u."avatarUpdatedAt",
            GREATEST(
              similarity(COALESCE(u.name, ''), ${q}),
              similarity(u.email, ${q})
            ) AS score
          FROM "users" u
          WHERE u.id <> ${callerId}
            AND GREATEST(
              similarity(COALESCE(u.name, ''), ${q}),
              similarity(u.email, ${q})
            ) > ${MIN_SIMILARITY}
            AND (
              GREATEST(
                similarity(COALESCE(u.name, ''), ${q}),
                similarity(u.email, ${q})
              ) < ${cursor.score}
              OR (
                GREATEST(
                  similarity(COALESCE(u.name, ''), ${q}),
                  similarity(u.email, ${q})
                ) = ${cursor.score}
                AND u.id > ${cursor.id}
              )
            )
          ORDER BY score DESC, u.id ASC
          LIMIT ${take}
        `
      : await this.prisma.$queryRaw<PersonRow[]>`
          SELECT
            u.id,
            u.email,
            u.name,
            u."avatarUpdatedAt",
            GREATEST(
              similarity(COALESCE(u.name, ''), ${q}),
              similarity(u.email, ${q})
            ) AS score
          FROM "users" u
          WHERE u.id <> ${callerId}
            AND GREATEST(
              similarity(COALESCE(u.name, ''), ${q}),
              similarity(u.email, ${q})
            ) > ${MIN_SIMILARITY}
          ORDER BY score DESC, u.id ASC
          LIMIT ${take}
        `;

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page.at(-1);
    const nextCursor =
      hasMore && last
        ? encodeSearchCursor(this.config.deriveKey("search-cursor"), {
            kind: "people",
            score: Number(last.score),
            id: last.id,
            q,
          })
        : null;

    const privateRoomByPeer = await this.loadPrivateRoomIdsForPeers(
      callerId,
      page.map((row) => row.id),
    );

    const items: SearchPersonItem[] = page.map((row) => ({
      id: row.id,
      email: row.email,
      name: row.name,
      avatarUpdatedAt: row.avatarUpdatedAt?.toISOString() ?? null,
      privateRoomId: privateRoomByPeer.get(row.id) ?? null,
    }));

    return { items, nextCursor };
  }

  private async searchRooms(
    callerId: string,
    q: string,
    limit: number,
    cursorRaw: string | undefined,
  ): Promise<GlobalSearchResponse["rooms"]> {
    if (limit <= 0) {
      return { items: [], nextCursor: null };
    }

    const cursor = decodeSearchCursor(
      this.config.deriveKey("search-cursor"),
      cursorRaw,
      "rooms",
      q,
    ) as RoomsSearchCursor | null;
    if (cursorRaw && !cursor) {
      return { items: [], nextCursor: null };
    }

    const take = limit + 1;
    const rows = cursor
      ? await this.prisma.$queryRaw<RoomRow[]>`
          SELECT
            r.id,
            COALESCE(me."nameAtLeave", r.name) AS name,
            r.kind,
            r."archivedAt",
            r."pluginId",
            r."pluginRoomType",
            similarity(COALESCE(me."nameAtLeave", r.name), ${q}) AS score
          FROM "rooms" r
          LEFT JOIN "room_participants" me ON me."roomId" = r.id AND me."userId" = ${callerId}
          WHERE r.kind IN (
              'ANNOUNCEMENT'::"RoomKind",
              'CHAT'::"RoomKind",
              'GROUP'::"RoomKind",
              'PLUGIN'::"RoomKind"
            )
            AND similarity(COALESCE(me."nameAtLeave", r.name), ${q}) > ${MIN_SIMILARITY}
            AND (
              (
                r.kind IN ('ANNOUNCEMENT'::"RoomKind", 'CHAT'::"RoomKind", 'PLUGIN'::"RoomKind")
                AND EXISTS (
                  SELECT 1
                  FROM "workspaces" w
                  INNER JOIN "memberships" mem
                    ON mem."projectId" = w."projectId" AND mem."userId" = ${callerId}
                  WHERE w.id = r."workspaceId"
                )
                AND (
                  r.kind <> 'PLUGIN'::"RoomKind"
                  OR EXISTS (
                    SELECT 1
                    FROM "plugin_installs" pi
                    WHERE pi."pluginId" = r."pluginId" AND pi.enabled
                  )
                )
              )
              OR (
                r.kind = 'GROUP'::"RoomKind"
                AND EXISTS (
                  SELECT 1
                  FROM "room_participants" rp
                  WHERE rp."roomId" = r.id AND rp."userId" = ${callerId}
                )
              )
            )
            AND (
              similarity(COALESCE(me."nameAtLeave", r.name), ${q}) < ${cursor.score}
              OR (
                similarity(COALESCE(me."nameAtLeave", r.name), ${q}) = ${cursor.score}
                AND r.id > ${cursor.id}
              )
            )
          ORDER BY score DESC, r.id ASC
          LIMIT ${take}
        `
      : await this.prisma.$queryRaw<RoomRow[]>`
          SELECT
            r.id,
            COALESCE(me."nameAtLeave", r.name) AS name,
            r.kind,
            r."archivedAt",
            r."pluginId",
            r."pluginRoomType",
            similarity(COALESCE(me."nameAtLeave", r.name), ${q}) AS score
          FROM "rooms" r
          LEFT JOIN "room_participants" me ON me."roomId" = r.id AND me."userId" = ${callerId}
          WHERE r.kind IN (
              'ANNOUNCEMENT'::"RoomKind",
              'CHAT'::"RoomKind",
              'GROUP'::"RoomKind",
              'PLUGIN'::"RoomKind"
            )
            AND similarity(COALESCE(me."nameAtLeave", r.name), ${q}) > ${MIN_SIMILARITY}
            AND (
              (
                r.kind IN ('ANNOUNCEMENT'::"RoomKind", 'CHAT'::"RoomKind", 'PLUGIN'::"RoomKind")
                AND EXISTS (
                  SELECT 1
                  FROM "workspaces" w
                  INNER JOIN "memberships" mem
                    ON mem."projectId" = w."projectId" AND mem."userId" = ${callerId}
                  WHERE w.id = r."workspaceId"
                )
                AND (
                  r.kind <> 'PLUGIN'::"RoomKind"
                  OR EXISTS (
                    SELECT 1
                    FROM "plugin_installs" pi
                    WHERE pi."pluginId" = r."pluginId" AND pi.enabled
                  )
                )
              )
              OR (
                r.kind = 'GROUP'::"RoomKind"
                AND EXISTS (
                  SELECT 1
                  FROM "room_participants" rp
                  WHERE rp."roomId" = r.id AND rp."userId" = ${callerId}
                )
              )
            )
          ORDER BY score DESC, r.id ASC
          LIMIT ${take}
        `;

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page.at(-1);
    const nextCursor =
      hasMore && last
        ? encodeSearchCursor(this.config.deriveKey("search-cursor"), {
            kind: "rooms",
            score: Number(last.score),
            id: last.id,
            q,
          })
        : null;

    const items: SearchRoomItem[] = page.map((row) => ({
      id: row.id,
      name: row.name,
      kind: row.kind,
      archivedAt: row.archivedAt?.toISOString() ?? null,
      plugin: toRoomPlugin(row),
    }));

    return { items, nextCursor };
  }

  private async searchMessages(
    callerId: string,
    q: string,
    limit: number,
    cursorRaw: string | undefined,
  ): Promise<GlobalSearchResponse["messages"]> {
    if (limit <= 0) {
      return { items: [], nextCursor: null };
    }

    const cursor = decodeSearchCursor(
      this.config.deriveKey("search-cursor"),
      cursorRaw,
      "messages",
      q,
    ) as MessagesSearchCursor | null;
    if (cursorRaw && !cursor) {
      return { items: [], nextCursor: null };
    }

    const take = limit + 1;
    const rows = cursor
      ? await this.prisma.$queryRaw<MessageRow[]>`
          SELECT
            m.id,
            m."roomId",
            m."parentId",
            m.title,
            m.body,
            m."createdAt",
            GREATEST(
              similarity(COALESCE(m.title, ''), ${q}),
              similarity(m.body, ${q})
            ) AS score,
            r.name AS "roomName",
            r.kind AS "roomKind",
            a.id AS "authorId",
            a.email AS "authorEmail",
            a.name AS "authorName",
            a."avatarUpdatedAt" AS "authorAvatarUpdatedAt"
          FROM "messages" m
          INNER JOIN "rooms" r ON r.id = m."roomId"
          INNER JOIN "users" a ON a.id = m."authorId"
          WHERE m.kind = 'USER'::"MessageKind"
            AND GREATEST(
              similarity(COALESCE(m.title, ''), ${q}),
              similarity(m.body, ${q})
            ) > ${MIN_SIMILARITY}
            AND (
              (
                r.kind IN ('ANNOUNCEMENT'::"RoomKind", 'CHAT'::"RoomKind")
                AND EXISTS (
                  SELECT 1
                  FROM "workspaces" w
                  INNER JOIN "memberships" mem
                    ON mem."projectId" = w."projectId" AND mem."userId" = ${callerId}
                  WHERE w.id = r."workspaceId"
                )
              )
              OR (
                r.kind IN ('PRIVATE'::"RoomKind", 'GROUP'::"RoomKind")
                AND EXISTS (
                  SELECT 1
                  FROM "room_participants" rp
                  WHERE rp."roomId" = r.id AND rp."userId" = ${callerId}
                    AND (rp."leftSequence" IS NULL OR m.sequence <= rp."leftSequence")
                )
              )
            )
            AND (
              GREATEST(
                similarity(COALESCE(m.title, ''), ${q}),
                similarity(m.body, ${q})
              ) < ${cursor.score}
              OR (
                GREATEST(
                  similarity(COALESCE(m.title, ''), ${q}),
                  similarity(m.body, ${q})
                ) = ${cursor.score}
                AND m."createdAt" < ${new Date(cursor.createdAt)}
              )
              OR (
                GREATEST(
                  similarity(COALESCE(m.title, ''), ${q}),
                  similarity(m.body, ${q})
                ) = ${cursor.score}
                AND m."createdAt" = ${new Date(cursor.createdAt)}
                AND m.id > ${cursor.id}
              )
            )
          ORDER BY score DESC, m."createdAt" DESC, m.id ASC
          LIMIT ${take}
        `
      : await this.prisma.$queryRaw<MessageRow[]>`
          SELECT
            m.id,
            m."roomId",
            m."parentId",
            m.title,
            m.body,
            m."createdAt",
            GREATEST(
              similarity(COALESCE(m.title, ''), ${q}),
              similarity(m.body, ${q})
            ) AS score,
            r.name AS "roomName",
            r.kind AS "roomKind",
            a.id AS "authorId",
            a.email AS "authorEmail",
            a.name AS "authorName",
            a."avatarUpdatedAt" AS "authorAvatarUpdatedAt"
          FROM "messages" m
          INNER JOIN "rooms" r ON r.id = m."roomId"
          INNER JOIN "users" a ON a.id = m."authorId"
          WHERE m.kind = 'USER'::"MessageKind"
            AND GREATEST(
              similarity(COALESCE(m.title, ''), ${q}),
              similarity(m.body, ${q})
            ) > ${MIN_SIMILARITY}
            AND (
              (
                r.kind IN ('ANNOUNCEMENT'::"RoomKind", 'CHAT'::"RoomKind")
                AND EXISTS (
                  SELECT 1
                  FROM "workspaces" w
                  INNER JOIN "memberships" mem
                    ON mem."projectId" = w."projectId" AND mem."userId" = ${callerId}
                  WHERE w.id = r."workspaceId"
                )
              )
              OR (
                r.kind IN ('PRIVATE'::"RoomKind", 'GROUP'::"RoomKind")
                AND EXISTS (
                  SELECT 1
                  FROM "room_participants" rp
                  WHERE rp."roomId" = r.id AND rp."userId" = ${callerId}
                    AND (rp."leftSequence" IS NULL OR m.sequence <= rp."leftSequence")
                )
              )
            )
          ORDER BY score DESC, m."createdAt" DESC, m.id ASC
          LIMIT ${take}
        `;

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page.at(-1);
    const nextCursor =
      hasMore && last
        ? encodeSearchCursor(this.config.deriveKey("search-cursor"), {
            kind: "messages",
            score: Number(last.score),
            createdAt: last.createdAt.toISOString(),
            id: last.id,
            q,
          })
        : null;

    const labels = await this.mentionLabelsByMessage(page.map((row) => row.id));
    const embedKinds = await this.embedKindsByMessage(page);
    const roomName = await this.roomNameResolver(callerId, page);
    const items: SearchMessageItem[] = page.map((row) => ({
      id: row.id,
      roomId: row.roomId,
      parentId: row.parentId,
      title: row.title,
      bodyPreview: messagePreview(row.body, labels.get(row.id), undefined, embedKinds.get(row.id)),
      createdAt: row.createdAt.toISOString(),
      room: {
        id: row.roomId,
        name: roomName(row),
        kind: row.roomKind,
      },
      author: {
        id: row.authorId,
        email: row.authorEmail,
        name: row.authorName,
        avatarUpdatedAt: row.authorAvatarUpdatedAt?.toISOString() ?? null,
      },
    }));

    return { items, nextCursor };
  }

  private async searchFiles(
    callerId: string,
    q: string,
    limit: number,
    cursorRaw: string | undefined,
  ): Promise<GlobalSearchResponse["files"]> {
    if (limit <= 0) {
      return { items: [], nextCursor: null };
    }

    const cursor = decodeSearchCursor(
      this.config.deriveKey("search-cursor"),
      cursorRaw,
      "files",
      q,
    ) as FilesSearchCursor | null;
    if (cursorRaw && !cursor) {
      return { items: [], nextCursor: null };
    }

    const take = limit + 1;
    // Prisma cannot express similarity() or the score/id seek.
    const rows = cursor
      ? await this.prisma.$queryRaw<FileRow[]>`
          SELECT
            f.id,
            f."originalName",
            m.id AS "messageId",
            m.body,
            m.title,
            m."parentId",
            parent.title AS "parentTitle",
            r.id AS "roomId",
            r.name AS "roomName",
            r.kind AS "roomKind",
            similarity(f."originalName", ${q}) AS score
          FROM "files" f
          INNER JOIN "message_attachments" ma ON ma."fileId" = f.id
          INNER JOIN "messages" m ON m.id = ma."messageId"
          INNER JOIN "rooms" r ON r.id = m."roomId"
          LEFT JOIN "messages" parent ON parent.id = m."parentId"
          WHERE similarity(f."originalName", ${q}) > ${MIN_SIMILARITY}
            AND (
              (
                r.kind IN ('ANNOUNCEMENT'::"RoomKind", 'CHAT'::"RoomKind")
                AND EXISTS (
                  SELECT 1
                  FROM "workspaces" w
                  INNER JOIN "memberships" mem
                    ON mem."projectId" = w."projectId" AND mem."userId" = ${callerId}
                  WHERE w.id = r."workspaceId"
                )
              )
              OR (
                r.kind IN ('PRIVATE'::"RoomKind", 'GROUP'::"RoomKind")
                AND EXISTS (
                  SELECT 1
                  FROM "room_participants" rp
                  WHERE rp."roomId" = r.id AND rp."userId" = ${callerId}
                    AND (rp."leftSequence" IS NULL OR m.sequence <= rp."leftSequence")
                )
              )
            )
            AND (
              similarity(f."originalName", ${q}) < ${cursor.score}
              OR (
                similarity(f."originalName", ${q}) = ${cursor.score}
                AND f.id > ${cursor.id}
              )
            )
          ORDER BY score DESC, f.id ASC
          LIMIT ${take}
        `
      : await this.prisma.$queryRaw<FileRow[]>`
          SELECT
            f.id,
            f."originalName",
            m.id AS "messageId",
            m.body,
            m.title,
            m."parentId",
            parent.title AS "parentTitle",
            r.id AS "roomId",
            r.name AS "roomName",
            r.kind AS "roomKind",
            similarity(f."originalName", ${q}) AS score
          FROM "files" f
          INNER JOIN "message_attachments" ma ON ma."fileId" = f.id
          INNER JOIN "messages" m ON m.id = ma."messageId"
          INNER JOIN "rooms" r ON r.id = m."roomId"
          LEFT JOIN "messages" parent ON parent.id = m."parentId"
          WHERE similarity(f."originalName", ${q}) > ${MIN_SIMILARITY}
            AND (
              (
                r.kind IN ('ANNOUNCEMENT'::"RoomKind", 'CHAT'::"RoomKind")
                AND EXISTS (
                  SELECT 1
                  FROM "workspaces" w
                  INNER JOIN "memberships" mem
                    ON mem."projectId" = w."projectId" AND mem."userId" = ${callerId}
                  WHERE w.id = r."workspaceId"
                )
              )
              OR (
                r.kind IN ('PRIVATE'::"RoomKind", 'GROUP'::"RoomKind")
                AND EXISTS (
                  SELECT 1
                  FROM "room_participants" rp
                  WHERE rp."roomId" = r.id AND rp."userId" = ${callerId}
                    AND (rp."leftSequence" IS NULL OR m.sequence <= rp."leftSequence")
                )
              )
            )
          ORDER BY score DESC, f.id ASC
          LIMIT ${take}
        `;

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page.at(-1);
    const nextCursor =
      hasMore && last
        ? encodeSearchCursor(this.config.deriveKey("search-cursor"), {
            kind: "files",
            score: Number(last.score),
            id: last.id,
            q,
          })
        : null;

    const labels = await this.mentionLabelsByMessage(page.map((row) => row.messageId));
    const embedKinds = await this.embedKindsByMessage(
      page.map((row) => ({ id: row.messageId, roomId: row.roomId, body: row.body })),
    );
    const roomName = await this.roomNameResolver(callerId, page);
    const items: SearchFileItem[] = page.map((row) => ({
      id: row.id,
      originalName: row.originalName,
      messageId: row.messageId,
      preview: filePreview(row, labels.get(row.messageId), embedKinds.get(row.messageId)),
      room: {
        id: row.roomId,
        name: roomName(row),
        kind: row.roomKind,
      },
    }));

    return { items, nextCursor };
  }

  /** Prefer greatest updatedAt, then id desc — same pair rule as private-user search. */
  private async loadPrivateRoomIdsForPeers(
    callerId: string,
    peerIds: string[],
  ): Promise<Map<string, string>> {
    if (peerIds.length === 0) {
      return new Map();
    }

    const mine = await this.prisma.roomParticipant.findMany({
      where: {
        userId: callerId,
        room: { kind: "PRIVATE" },
      },
      select: {
        room: {
          select: {
            id: true,
            updatedAt: true,
            participants: { select: { userId: true } },
          },
        },
      },
    });

    const peerSet = new Set(peerIds);
    const byPeer = new Map<string, { id: string; updatedAt: Date }>();
    for (const row of mine as PrivatePeerRoomRow[]) {
      const participants = row.room.participants;
      if (participants.length !== 2) {
        continue;
      }
      const peer = participants.find((participant) => participant.userId !== callerId);
      if (!peer || !peerSet.has(peer.userId)) {
        continue;
      }
      const previous = byPeer.get(peer.userId);
      if (
        !previous ||
        row.room.updatedAt.getTime() > previous.updatedAt.getTime() ||
        (row.room.updatedAt.getTime() === previous.updatedAt.getTime() &&
          row.room.id.localeCompare(previous.id) > 0)
      ) {
        byPeer.set(peer.userId, { id: row.room.id, updatedAt: row.room.updatedAt });
      }
    }

    const ids = new Map<string, string>();
    for (const [peerId, room] of byPeer) {
      ids.set(peerId, room.id);
    }
    return ids;
  }

  private async roomNameResolver(
    callerId: string,
    rows: readonly RoomContextRow[],
  ): Promise<(row: RoomContextRow) => string> {
    const groupRows = rows.filter((row) => row.roomKind === "GROUP");
    const groupIds = [...new Set(groupRows.map((row) => row.roomId))];
    const departed =
      groupIds.length === 0
        ? []
        : await this.prisma.roomParticipant.findMany({
            where: { userId: callerId, roomId: { in: groupIds }, leftAt: { not: null } },
            select: { roomId: true, nameAtLeave: true },
          });
    const retained = new Map(departed.map((row) => [row.roomId, row.nameAtLeave] as const));
    const unnamedIds = [
      ...new Set(
        groupRows
          .filter((row) => row.roomName === null && !retained.has(row.roomId))
          .map((row) => row.roomId),
      ),
    ];
    const groups =
      unnamedIds.length === 0
        ? []
        : await this.prisma.room.findMany({
            where: { id: { in: unnamedIds } },
            select: { id: true, participants: activeParticipantsInclude },
          });
    const derived = new Map(
      groups.map((group) => [group.id, groupDisplayName(null, group.participants, callerId)]),
    );
    return (row) => retained.get(row.roomId) ?? row.roomName ?? derived.get(row.roomId) ?? "";
  }

  /** Kinds of the cards each message references, so previews read `[poll]`, not a token. */
  private async embedKindsByMessage(
    rows: readonly { id: string; roomId: string; body: string }[],
  ): Promise<Map<string, Record<string, string>>> {
    const embeds = await this.embeds.loadForMessages(rows);
    return new Map([...embeds].map(([messageId, list]) => [messageId, embedKindMap(list)]));
  }

  /** Display names for the user mentions of each message, so previews read `@Ada`, not an id. */
  private async mentionLabelsByMessage(
    messageIds: string[],
  ): Promise<Map<string, Record<string, string>>> {
    const byMessage = new Map<string, Record<string, string>>();
    if (messageIds.length === 0) {
      return byMessage;
    }
    const rows = await this.prisma.messageMention.findMany({
      where: { messageId: { in: messageIds }, kind: "USER", userId: { not: null } },
      select: { messageId: true, user: { select: { id: true, email: true, name: true } } },
    });
    for (const row of rows) {
      if (!row.user) {
        continue;
      }
      const labels = byMessage.get(row.messageId) ?? {};
      labels[row.user.id] = mentionLabel(row.user);
      byMessage.set(row.messageId, labels);
    }
    return byMessage;
  }
}

function emptyResponse(): GlobalSearchResponse {
  return {
    people: { items: [], nextCursor: null },
    rooms: { items: [], nextCursor: null },
    messages: { items: [], nextCursor: null },
    files: { items: [], nextCursor: null },
  };
}

function filePreview(
  row: FileRow,
  labels: Record<string, string> | undefined,
  embedKinds: Record<string, string> | undefined,
): string {
  if (row.roomKind === "ANNOUNCEMENT") {
    if (row.parentId) {
      return row.parentTitle ?? "";
    }
    return row.title ?? "";
  }
  return messagePreview(row.body, labels, undefined, embedKinds);
}
