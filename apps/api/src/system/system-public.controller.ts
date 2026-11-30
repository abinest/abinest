import { type PublicInstanceInfo } from "@abinest/contracts";
import { Controller, Get } from "@nestjs/common";

import { Public } from "../auth/decorators/public.decorator";

import { SystemPublicService } from "./system-public.service";

// Kept apart from the admin controllers, so nothing there can become public by accident.
@Public()
@Controller("system/public")
export class SystemPublicController {
  constructor(private readonly publicInfo: SystemPublicService) {}

  @Get()
  read(): PublicInstanceInfo {
    return this.publicInfo.read();
  }
}
