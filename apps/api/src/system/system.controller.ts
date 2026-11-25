import { type UpdateStatus } from "@abinest/contracts";
import { Controller, Get } from "@nestjs/common";

import { Roles } from "../auth/decorators/roles.decorator";

import { UpdateCheckService } from "./update-check.service";

@Controller("system")
@Roles("ADMIN")
export class SystemController {
  constructor(private readonly updates: UpdateCheckService) {}

  @Get("update")
  getUpdate(): Promise<UpdateStatus> {
    return this.updates.getStatus();
  }
}
