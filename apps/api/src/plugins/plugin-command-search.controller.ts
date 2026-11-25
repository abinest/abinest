import { type AuthUser, type CommandCandidates } from "@abinest/contracts";
import { Controller, Get, Param, Query } from "@nestjs/common";

import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { loadVisibleRoom } from "../rooms/room-access";

import { ListCommandCandidatesDto } from "./dto/list-command-candidates.dto";
import { PluginCommandRegistry } from "./plugin-command-registry";

const CANDIDATE_LIMIT = 20;

/** Commands a member can insert in a room. Lives here so rooms/ and messages/ stay free of host logic. */
@Controller()
export class PluginCommandSearchController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly commands: PluginCommandRegistry,
  ) {}

  @Get("rooms/:id/command/search")
  async search(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Query() query: ListCommandCandidatesDto,
  ): Promise<CommandCandidates> {
    const room = await loadVisibleRoom(this.prisma, user.userId, id);
    if (room.kind !== "CHAT" && room.kind !== "GROUP") {
      return { commands: [] };
    }
    const prefix = query.q?.trim().toLowerCase() ?? "";
    const commands = this.commands
      .list()
      .filter((command) => command.name.startsWith(prefix))
      .slice(0, CANDIDATE_LIMIT);
    return { commands };
  }
}
