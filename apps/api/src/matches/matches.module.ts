import { forwardRef, Module } from "@nestjs/common";
import { ScorerAssignmentController } from "./scorer-assignment.controller";
import { ScorerAssignmentService } from "./scorer-assignment.service";
import { MatchLifecycleController } from "./match-lifecycle.controller";
import { MatchLifecycleService } from "./match-lifecycle.service";
import { ScoringController } from "./scoring.controller";
import { ScoringService } from "./scoring.service";
import { AuthModule } from "../auth/auth.module";
import { FixturesModule } from "../fixtures/fixtures.module";
import { RealtimeModule } from "../realtime/realtime.module";
import { StatsModule } from "../stats/stats.module";

@Module({
  imports: [AuthModule, forwardRef(() => FixturesModule), RealtimeModule, forwardRef(() => StatsModule)],
  controllers: [ScorerAssignmentController, MatchLifecycleController, ScoringController],
  providers: [ScorerAssignmentService, MatchLifecycleService, ScoringService],
  exports: [ScoringService, MatchLifecycleService],
})
export class MatchesModule {}
