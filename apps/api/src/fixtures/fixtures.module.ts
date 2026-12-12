import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module";
import { PermissionService } from "../auth/permissions";
import { AuthModule } from "../auth/auth.module";
import { AuditModule } from "../audit/audit.module";
import { FixturesService } from "./fixtures.service";
import { FixturesController, FixtureEditController } from "./fixtures.controller";

@Module({
  imports: [PrismaModule, AuditModule, AuthModule],
  controllers: [FixturesController, FixtureEditController],
  providers: [FixturesService, PermissionService],
  exports: [FixturesService],
})
export class FixturesModule {}
