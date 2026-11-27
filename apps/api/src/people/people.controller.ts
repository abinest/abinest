import { type AuthUser } from "@abinest/contracts";
import { Controller, Get, Query } from "@nestjs/common";

import { CurrentUser } from "../auth/decorators/current-user.decorator";

import { PeopleSearchDto } from "./dto/people-search.dto";
import { PeopleService } from "./people.service";

@Controller("people")
export class PeopleController {
  constructor(private readonly people: PeopleService) {}

  @Get()
  search(@CurrentUser() user: AuthUser, @Query() query: PeopleSearchDto) {
    return this.people.search(user.userId, query);
  }
}
