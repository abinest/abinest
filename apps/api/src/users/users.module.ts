import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";

import { UsersAvatarController } from "./users-avatar.controller";
import { UsersController } from "./users.controller";
import { UsersService } from "./users.service";

@Module({
  imports: [AuthModule],
  controllers: [UsersController, UsersAvatarController],
  providers: [UsersService],
})
export class UsersModule {}
