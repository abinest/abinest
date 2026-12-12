import { Controller, Get, Param } from "@nestjs/common";

import { Roles } from "../auth/decorators/roles.decorator";
import { ServeFile } from "../common/serve-file.decorator";

import { PluginListingFiles } from "./plugin-listing-files";

@Controller("plugins")
@Roles("ADMIN")
export class PluginListingController {
  constructor(private readonly files: PluginListingFiles) {}

  @Get(":pluginId/listing/icon")
  @ServeFile()
  icon(@Param("pluginId") pluginId: string) {
    return this.files.icon(pluginId);
  }

  @Get(":pluginId/listing/screenshots/:position")
  @ServeFile()
  screenshot(@Param("pluginId") pluginId: string, @Param("position") position: string) {
    return this.files.screenshot(pluginId, position);
  }

  @Get(":pluginId/listing/changelog")
  @ServeFile()
  changelog(@Param("pluginId") pluginId: string) {
    return this.files.changelog(pluginId);
  }
}
