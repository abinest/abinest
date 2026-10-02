import { Global, Module } from "@nestjs/common";

import { PrismaService } from "./prisma.service";

/** Provides a single, connection-managed Prisma client across the app. */
@Global()
@Module({
  providers: [PrismaService],
  exports: [PrismaService],
})
export class PrismaModule {}
