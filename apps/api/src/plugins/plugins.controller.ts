import { type PluginInstallItem, type PluginInstallList } from "@abinest/contracts";
import { Body, Controller, Get, Param, Patch } from "@nestjs/common";

import { Roles } from "../auth/decorators/roles.decorator";

import { UpdatePluginDto } from "./dto/update-plugin.dto";
import { PluginsService } from "./plugins.service";

@Controller("plugins")
@Roles("ADMIN")
export class PluginsController {
  constructor(private readonly plugins: PluginsService) {}

  @Get()
  list(): Promise<PluginInstallList> {
    return this.plugins.list();
  }

  @Patch(":pluginId")
  setEnabled(
    @Param("pluginId") pluginId: string,
    @Body() dto: UpdatePluginDto,
  ): Promise<PluginInstallItem> {
    return this.plugins.setEnabled(pluginId, dto.enabled);
  }
}
