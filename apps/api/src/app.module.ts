import { Module } from "@nestjs/common";
import { PrismaModule } from "./prisma/prisma.module";
import { AuditModule } from "./audit/audit.module";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { RolesModule } from "./roles/roles.module";
import { MatchesModule } from "./matches/matches.module";
import { HealthController } from "./health/health.controller";

@Module({
  imports: [PrismaModule, AuditModule, AuthModule, UsersModule, RolesModule, MatchesModule],
  controllers: [HealthController],
})
export class AppModule {}
