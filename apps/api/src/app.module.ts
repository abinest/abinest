import { Module } from "@nestjs/common";
import { EventEmitterModule } from "@nestjs/event-emitter";

import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { AuthModule } from "./auth/auth.module";
import { CallsModule } from "./calls/calls.module";
import { AppConfigModule } from "./config/config.module";
import { FilesModule } from "./files/files.module";
import { ImageProcessModule } from "./image-process/image-process.module";
import { LoggerAppModule } from "./logger/logger.module";
import { MailModule } from "./mail/mail.module";
import { MessagesModule } from "./messages/messages.module";
import { NotificationModule } from "./notification/notification.module";
import { PeopleModule } from "./people/people.module";
import { PluginChannelsModule } from "./plugin-channels/plugin-channels.module";
import { PluginsModule } from "./plugins/plugins.module";
import { PreferencesModule } from "./preferences/preferences.module";
import { PrismaModule } from "./prisma/prisma.module";
import { ProjectsModule } from "./projects/projects.module";
import { RealtimeModule } from "./realtime/realtime.module";
import { RoomsModule } from "./rooms/rooms.module";
import { SearchModule } from "./search/search.module";
import { SeedModule } from "./seed/seed.module";
import { StorageModule } from "./storage/storage.module";
import { SystemModule } from "./system/system.module";
import { SystemSettingsModule } from "./system-settings/system-settings.module";
import { TimesheetModule } from "./timesheet/timesheet.module";
import { UploadModule } from "./upload/upload.module";
import { UsersModule } from "./users/users.module";
import { WorkspacesModule } from "./workspaces/workspaces.module";

@Module({
  imports: [
    EventEmitterModule.forRoot({ wildcard: false }),
    AppConfigModule,
    LoggerAppModule,
    PrismaModule,
    SystemSettingsModule,
    UploadModule,
    SeedModule,
    AuthModule,
    PreferencesModule,
    UsersModule,
    PeopleModule,
    TimesheetModule,
    ProjectsModule,
    WorkspacesModule,
    RoomsModule,
    MessagesModule,
    SearchModule,
    CallsModule,
    RealtimeModule,
    MailModule,
    NotificationModule,
    PluginChannelsModule,
    PluginsModule,
    SystemModule,
    ImageProcessModule,
    StorageModule,
    FilesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
