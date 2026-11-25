import { Module } from "@nestjs/common";
import { EventEmitterModule } from "@nestjs/event-emitter";

import { AppController } from "./app.controller";
import { AppService } from "./app.service";
import { AuthModule } from "./auth/auth.module";
import { AppConfigModule } from "./config/config.module";
import { FilesModule } from "./files/files.module";
import { ImageProcessModule } from "./image-process/image-process.module";
import { LoggerAppModule } from "./logger/logger.module";
import { MailModule } from "./mail/mail.module";
import { MessagesModule } from "./messages/messages.module";
import { NotificationModule } from "./notification/notification.module";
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
import { UsersModule } from "./users/users.module";
import { WorkspacesModule } from "./workspaces/workspaces.module";

/**
 * Storage and mail stay opt-in via env flags (default false). Zod validates the
 * matching required vars; here we only gate Nest provider registration so
 * clients/transports are never constructed when disabled. Notifications always
 * load; `NotificationService` no-ops when `NOTIFICATION_ENABLED` is false.
 * Files ride with storage: no FilesModule when STORAGE_ENABLED is false.
 * ImageProcessModule is always loaded (CPU transform, no external credentials).
 */
@Module({
  imports: [
    EventEmitterModule.forRoot({ wildcard: false }),
    AppConfigModule,
    LoggerAppModule,
    PrismaModule,
    SystemSettingsModule,
    SeedModule,
    AuthModule,
    PreferencesModule,
    UsersModule,
    TimesheetModule,
    ProjectsModule,
    WorkspacesModule,
    RoomsModule,
    MessagesModule,
    SearchModule,
    RealtimeModule,
    NotificationModule,
    PluginsModule,
    SystemModule,
    ImageProcessModule,
    ...(process.env.STORAGE_ENABLED === "true" ? [StorageModule, FilesModule] : []),
    ...(process.env.MAIL_ENABLED === "true" ? [MailModule] : []),
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
