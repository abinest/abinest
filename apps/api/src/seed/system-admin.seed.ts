import { Injectable, Logger } from "@nestjs/common";
import * as argon2 from "argon2";

import { AppConfigService } from "../config/app-config.service";
import { PrismaService } from "../prisma/prisma.service";

import { type RuntimeSeed } from "./seed.types";

/**
 * Creates the platform admin when the user table is empty.
 * A unique-email collision means another process won the race; that is success.
 */
@Injectable()
export class SystemAdminSeed implements RuntimeSeed {
  readonly name = "system-admin";

  private readonly logger = new Logger(SystemAdminSeed.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  async run(): Promise<void> {
    const existingUsers = await this.prisma.user.count({
      where: { role: { in: ["USER", "ADMIN"] } },
    });
    if (existingUsers > 0) {
      return;
    }

    const email = this.config.adminEmail?.toLowerCase();
    const password = this.config.adminPassword;
    if (!email || !password) {
      throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD are required when the user table is empty.");
    }

    const passwordHash = await argon2.hash(password);

    try {
      await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          name: null,
          role: "ADMIN",
          emailVerified: true,
        },
      });
    } catch (error) {
      if (isUniqueConstraintError(error) && (await this.userExists(email))) {
        return;
      }
      throw error;
    }

    this.logger.log(`Created system admin ${email}`);
  }

  private async userExists(email: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    return user !== null;
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
