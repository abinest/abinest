import {
  createWorkspaceRoomSchema,
  type AuthUser,
  type CreateWorkspaceRoomInput,
} from "@abinest/contracts";
import { Body, Controller, Delete, HttpCode, Param, Patch, Post, Put } from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";

import { CurrentUser } from "../auth/decorators/current-user.decorator";

import { CreateWorkspaceDto } from "./dto/create-workspace.dto";
import { ReorderWorkspaceRoomsDto } from "./dto/reorder-workspace-rooms.dto";
import { ReorderWorkspacesDto } from "./dto/reorder-workspaces.dto";
import { UpdateWorkspaceRoomDto } from "./dto/update-workspace-room.dto";
import { UpdateWorkspaceDto } from "./dto/update-workspace.dto";
import { WorkspacesService } from "./workspaces.service";

@Controller("projects/:slug/workspaces")
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Body() dto: CreateWorkspaceDto,
  ) {
    return this.workspaces.create(user.userId, slug, dto);
  }

  @Put("order")
  @HttpCode(204)
  async reorder(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Body() dto: ReorderWorkspacesDto,
  ): Promise<void> {
    await this.workspaces.reorder(user.userId, slug, dto);
  }

  @Patch(":workspaceSlug")
  update(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Body() dto: UpdateWorkspaceDto,
  ) {
    return this.workspaces.update(user.userId, slug, workspaceSlug, dto);
  }

  @Delete(":workspaceSlug")
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Param("workspaceSlug") workspaceSlug: string,
  ): Promise<void> {
    await this.workspaces.remove(user.userId, slug, workspaceSlug);
  }

  @Post(":workspaceSlug/rooms")
  createRoom(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Body(new ZodValidationPipe(createWorkspaceRoomSchema)) input: CreateWorkspaceRoomInput,
  ) {
    return this.workspaces.createRoom(user.userId, slug, workspaceSlug, input);
  }

  @Put(":workspaceSlug/rooms/order")
  @HttpCode(204)
  async reorderRooms(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Body() dto: ReorderWorkspaceRoomsDto,
  ): Promise<void> {
    await this.workspaces.reorderRooms(user.userId, slug, workspaceSlug, dto);
  }

  @Patch(":workspaceSlug/rooms/:roomSlug")
  updateRoom(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Param("roomSlug") roomSlug: string,
    @Body() dto: UpdateWorkspaceRoomDto,
  ) {
    return this.workspaces.updateRoom(user.userId, slug, workspaceSlug, roomSlug, dto);
  }

  @Post(":workspaceSlug/rooms/:roomSlug/archive")
  archiveRoom(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Param("roomSlug") roomSlug: string,
  ) {
    return this.workspaces.archiveRoom(user.userId, slug, workspaceSlug, roomSlug);
  }

  @Post(":workspaceSlug/rooms/:roomSlug/restore")
  restoreRoom(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Param("roomSlug") roomSlug: string,
  ) {
    return this.workspaces.restoreRoom(user.userId, slug, workspaceSlug, roomSlug);
  }

  @Delete(":workspaceSlug/rooms/:roomSlug")
  @HttpCode(204)
  async removeRoom(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Param("workspaceSlug") workspaceSlug: string,
    @Param("roomSlug") roomSlug: string,
  ): Promise<void> {
    await this.workspaces.removeRoom(user.userId, slug, workspaceSlug, roomSlug);
  }
}
