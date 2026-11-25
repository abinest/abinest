import { type PluginList, type PluginListItem } from "@abinest/contracts";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ZodValidationPipe } from "nestjs-zod";

import { Roles } from "../auth/decorators/roles.decorator";

import { InstallPluginDto } from "./dto/install-plugin.dto";
import { UninstallPluginQueryDto } from "./dto/uninstall-plugin-query.dto";
import { UpdatePluginDto } from "./dto/update-plugin.dto";
import { updateRegistryPluginSchema } from "./dto/update-registry-plugin.dto";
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

  @Post(":pluginId/update")
  @HttpCode(HttpStatus.OK)
  update(
    @Param("pluginId") pluginId: string,
    @Body(new ZodValidationPipe(updateRegistryPluginSchema)) _body: unknown,
  ): Promise<PluginListItem> {
    return this.plugins.update(pluginId);
  }

  @Patch(":pluginId")
  setEnabled(
    @Param("pluginId") pluginId: string,
    @Body() dto: UpdatePluginDto,
  ): Promise<PluginListItem> {
    return this.plugins.setEnabled(pluginId, dto.enabled);
  }

  @Delete(":pluginId")
  @HttpCode(HttpStatus.NO_CONTENT)
  uninstall(
    @Param("pluginId") pluginId: string,
    @Query() query: UninstallPluginQueryDto,
  ): Promise<void> {
    return this.plugins.uninstall(pluginId, { purgeData: query.purgeData });
  }
}
