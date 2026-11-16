import { randomBytes } from "node:crypto";

import {
  ErrorCode,
  type PluginInstallItem,
  type PluginInstallList,
  type PluginManifest,
} from "@abinest/contracts";
import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import * as argon2 from "argon2";

import { AppException } from "../common/errors/app.exception";
import { UserRole } from "../generated/prisma/enums";
import { MessagesService } from "../messages/messages.service";
import { PrismaService } from "../prisma/prisma.service";

import { PluginHost } from "./plugin-host";
import { PluginMessageGateway } from "./plugin-message-gateway";

/** Plugin install rows, persona users and plugin schemas. Loading and running live in `PluginHost`. */
@Injectable()
export class PluginsService implements OnModuleInit {
  private readonly logger = new Logger(PluginsService.name);

  constructor(
    private readonly prisma: PrismaService,
    readonly host: PluginHost,
    private readonly messages: MessagesService,
    messageGateway: PluginMessageGateway,
  ) {
    messageGateway.configure((pluginId, input) =>
      this.messages.createForPlugin(pluginId, input.roomId, input.body),
    );
  }

  async onModuleInit(): Promise<void> {
    for (const plugin of await this.host.discover()) {
      const row = await this.prisma.pluginInstall.upsert({
        where: { pluginId: plugin.pluginId },
        create: { pluginId: plugin.pluginId, enabled: true },
        update: {},
      });

      if (row.enabled) {
        await this.host.launch(plugin, {
          beforeStart: () =>
            this.ensurePersona(plugin.pluginId, plugin.manifest, row.personaUserId),
        });
      }
    }
  }

  async list(): Promise<PluginInstallList> {
    const rows = await this.prisma.pluginInstall.findMany({ orderBy: { pluginId: "asc" } });
    const data = await Promise.all(rows.map((row) => this.toItem(row.pluginId, row.enabled)));
    return { data };
  }

  async setEnabled(pluginId: string, enabled: boolean): Promise<PluginInstallItem> {
    const row = await this.prisma.pluginInstall.findUnique({ where: { pluginId } });
    if (!row) {
      throw new AppException(ErrorCode.PLUGIN_NOT_FOUND);
    }

    if (row.enabled !== enabled) {
      await this.prisma.pluginInstall.update({ where: { pluginId }, data: { enabled } });

      if (!enabled) {
        await this.host.stop(pluginId);
      } else {
        const plugin = await this.host.find(pluginId);
        if (plugin) {
          await this.host.launch(plugin, {
            beforeStart: () => this.ensurePersona(pluginId, plugin.manifest, row.personaUserId),
          });
        }
      }
    }

    return this.toItem(pluginId, enabled);
  }

  /**
   * Stop-then-start of one enabled plugin from the files on disk. Never throws: a failed find,
   * persona or launch leaves the plugin not running and `enabled` untouched.
   */
  async reload(pluginId: string): Promise<void> {
    try {
      const row = await this.prisma.pluginInstall.findUnique({ where: { pluginId } });
      if (!row?.enabled) {
        return;
      }

      await this.host.stop(pluginId);
      const plugin = await this.host.find(pluginId);
      if (!plugin) {
        this.logger.warn(`plugin ${pluginId} reload skipped: manifest unreadable`);
        return;
      }
      const launched = await this.host.launch(plugin, {
        migrate: false,
        beforeStart: () => this.ensurePersona(pluginId, plugin.manifest, row.personaUserId),
      });
      if (launched) {
        this.logger.log(`Plugin [${pluginId}] reloaded.`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`plugin ${pluginId} reload failed: ${message}`);
    }
  }

  private async toItem(pluginId: string, enabled: boolean): Promise<PluginInstallItem> {
    const plugin = await this.host.find(pluginId);
    return {
      pluginId,
      enabled,
      running: this.host.isRunning(pluginId),
      version: plugin?.manifest.version ?? null,
    };
  }

  private async ensurePersona(
    pluginId: string,
    manifest: PluginManifest,
    personaUserId: string | null,
  ): Promise<boolean> {
    if (!manifest.persona) {
      return true;
    }

    try {
      if (personaUserId) {
        await this.prisma.user.update({
          where: { id: personaUserId },
          data: { name: manifest.persona.name },
        });
        return true;
      }

      const passwordHash = await argon2.hash(randomBytes(32).toString("hex"));
      const email = `${pluginId}@bot.example.com`.toLowerCase();
      await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            email,
            passwordHash,
            name: manifest.persona?.name ?? pluginId,
            role: UserRole.BOT,
            emailVerified: true,
          },
        });
        await tx.pluginInstall.update({
          where: { pluginId },
          data: { personaUserId: user.id },
        });
      });
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`plugin ${pluginId} persona failed: ${message}`);
      return false;
    }
  }
}
