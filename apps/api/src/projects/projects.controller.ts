import { type AuthUser } from "@app/contracts";
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from "@nestjs/common";

import { CurrentUser } from "../auth/decorators/current-user.decorator";

import { CreateProjectDto } from "./dto/create-project.dto";
import { ListProjectsDto } from "./dto/list-projects.dto";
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
