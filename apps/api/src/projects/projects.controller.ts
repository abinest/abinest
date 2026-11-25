import { type AuthUser } from "@abinest/contracts";
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from "@nestjs/common";

import { CurrentUser } from "../auth/decorators/current-user.decorator";

import { CreateJoinTokenDto } from "./dto/create-join-token.dto";
import { CreateProjectDto } from "./dto/create-project.dto";
import { ListProjectsDto } from "./dto/list-projects.dto";
import { UpdateMembershipRoleDto } from "./dto/update-membership-role.dto";
import { UpdateProjectDto } from "./dto/update-project.dto";
import { ProjectsService } from "./projects.service";

@Controller("projects")
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProjectDto) {
    return this.projects.create(user.userId, dto);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: ListProjectsDto) {
    return this.projects.list(user.userId, query);
  }

  @Get(":slug/members")
  listMembers(@CurrentUser() user: AuthUser, @Param("slug") slug: string) {
    return this.projects.listMembers(user.userId, slug);
  }

  @Patch(":slug/members/:userId")
  updateMemberRole(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Param("userId") memberUserId: string,
    @Body() dto: UpdateMembershipRoleDto,
  ) {
    return this.projects.updateMemberRole(user.userId, slug, memberUserId, dto);
  }

  @Delete(":slug/members/:userId")
  @HttpCode(204)
  async removeMember(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Param("userId") memberUserId: string,
  ): Promise<void> {
    await this.projects.removeMember(user.userId, slug, memberUserId);
  }

  @Post(":slug/join-tokens")
  createJoinToken(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Body() dto: CreateJoinTokenDto,
  ) {
    return this.projects.createJoinToken(user.userId, slug, dto);
  }

  @Get(":slug/join-tokens")
  listJoinTokens(@CurrentUser() user: AuthUser, @Param("slug") slug: string) {
    return this.projects.listJoinTokens(user.userId, slug);
  }

  @Post(":slug/join-tokens/:tokenId/revoke")
  revokeJoinToken(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Param("tokenId") tokenId: string,
  ) {
    return this.projects.revokeJoinToken(user.userId, slug, tokenId);
  }

  @Get(":slug")
  get(@CurrentUser() user: AuthUser, @Param("slug") slug: string) {
    return this.projects.get(user.userId, slug);
  }

  @Patch(":slug")
  update(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projects.update(user.userId, slug, dto);
  }

  @Delete(":slug")
  @HttpCode(204)
  async remove(@CurrentUser() user: AuthUser, @Param("slug") slug: string): Promise<void> {
    await this.projects.remove(user.userId, slug);
  }
}
