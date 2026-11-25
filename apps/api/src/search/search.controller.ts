import { type AuthUser } from "@abinest/contracts";
import { Controller, Get, Query } from "@nestjs/common";

import { CurrentUser } from "../auth/decorators/current-user.decorator";

import { GlobalSearchDto } from "./dto/global-search.dto";
import { SearchService } from "./search.service";

@Controller("search")
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  searchGrouped(@CurrentUser() user: AuthUser, @Query() query: GlobalSearchDto) {
    return this.search.search(user.userId, query);
  }
}
