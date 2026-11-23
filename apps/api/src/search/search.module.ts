import { Module } from "@nestjs/common";

import { PluginEmbedsModule } from "../plugin-embeds/plugin-embeds.module";

import { SearchController } from "./search.controller";
import { SearchService } from "./search.service";

@Module({
  imports: [PluginEmbedsModule],
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
