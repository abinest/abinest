import { type AuthUser } from "@abinest/contracts";
import { Body, Controller, Get, Param, Put, Query } from "@nestjs/common";

import { CurrentUser } from "../auth/decorators/current-user.decorator";

import { EntrySearchQueryDto } from "./dto/entry-search-query.dto";
import { SaveWeekDto } from "./dto/save-week.dto";
import { WeekQueryDto } from "./dto/week-query.dto";
import { TimesheetService } from "./timesheet.service";

@Controller("timesheet")
export class TimesheetController {
  constructor(private readonly timesheet: TimesheetService) {}

  @Get("projects/:slug/entries")
  entries(
    @CurrentUser() user: AuthUser,
    @Param("slug") slug: string,
    @Query() query: EntrySearchQueryDto,
  ) {
    return this.timesheet.searchEntries(user.userId, slug, query);
  }

  @Get()
  get(@CurrentUser() user: AuthUser, @Query() query: WeekQueryDto) {
    return this.timesheet.get(user.userId, query.week);
  }

  @Put()
  save(@CurrentUser() user: AuthUser, @Query() query: WeekQueryDto, @Body() dto: SaveWeekDto) {
    return this.timesheet.save(user.userId, query.week, dto);
  }
}
