import { type PluginList, type PluginListItem } from "@abinest/contracts";
import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";

import { Roles } from "../auth/decorators/roles.decorator";

import { InstallPluginDto } from "./dto/install-plugin.dto";
import { UpdatePluginDto } from "./dto/update-plugin.dto";
import { PluginsService } from "./plugins.service";

@Controller("plugins")
@Roles("ADMIN")
export class PluginsController {
  constructor(private readonly plugins: PluginsService) {}

  @Get()
  list(): Promise<PluginList> {
    return this.plugins.list();
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  install(@Body() dto: InstallPluginDto): Promise<PluginListItem> {
    return this.plugins.install(dto);
  }

  @Patch(":pluginId")
  setEnabled(
    @Param("pluginId") pluginId: string,
    @Body() dto: UpdatePluginDto,
  ): Promise<PluginListItem> {
    return this.plugins.setEnabled(pluginId, dto.enabled);
  }
}
