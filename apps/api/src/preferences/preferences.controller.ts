import { type AuthUser } from "@abinest/contracts";
import { Body, Controller, Get, Patch } from "@nestjs/common";

import { CurrentUser } from "../auth/decorators/current-user.decorator";

import { UpdatePreferencesDto } from "./dto/update-preferences.dto";
import { UserPreferencesService } from "./user-preferences.service";

@Controller("preferences")
export class PreferencesController {
  constructor(private readonly preferences: UserPreferencesService) {}

  @Get()
  getMine(@CurrentUser() user: AuthUser) {
    return this.preferences.resolve(user.userId);
  }

  @Patch()
  updateMine(@CurrentUser() user: AuthUser, @Body() dto: UpdatePreferencesDto) {
    return this.preferences.applyPatch(user.userId, dto);
  }
}
