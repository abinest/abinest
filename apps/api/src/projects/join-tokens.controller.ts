import { type AuthUser } from "@abinest/contracts";
import { Controller, Get, Param, Post } from "@nestjs/common";

import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Public } from "../auth/decorators/public.decorator";

import { ProjectsService } from "./projects.service";

@Controller("join-tokens")
export class JoinTokensController {
  constructor(private readonly projects: ProjectsService) {}

  @Public()
  @Get(":token")
  preview(@Param("token") token: string) {
    return this.projects.previewJoinToken(token);
  }

  @Post(":token/accept")
  accept(@CurrentUser() user: AuthUser, @Param("token") token: string) {
    return this.projects.acceptJoinToken(user.userId, token);
  }
}
