import { Module } from "@nestjs/common";
import { PrismaModule } from "./prisma/prisma.module";
import { AuditModule } from "./audit/audit.module";
import { AuthModule } from "./auth/auth.module";
import { UsersModule } from "./users/users.module";
import { RolesModule } from "./roles/roles.module";
import { MatchesModule } from "./matches/matches.module";
import { StatsModule } from "./stats/stats.module";
import { AdminModule } from "./admin/admin.module";
import { PaymentsModule } from "./payments/payments.module";
import { AnalyticsModule } from "./analytics/analytics.module";
import { TournamentsModule } from "./tournaments/tournaments.module";
import { PlayersModule } from "./players/players.module";
import { TeamsModule } from "./teams/teams.module";
import { FixturesModule } from "./fixtures/fixtures.module";
import { RealtimeModule } from "./realtime/realtime.module";
import { HealthController } from "./health/health.controller";

@Module({
  imports: [PrismaModule, AuditModule, AuthModule, UsersModule, RolesModule, MatchesModule, TournamentsModule, PlayersModule, TeamsModule, FixturesModule, RealtimeModule, StatsModule, AdminModule, PaymentsModule, AnalyticsModule],
  controllers: [HealthController],
})
export class AppModule {}
