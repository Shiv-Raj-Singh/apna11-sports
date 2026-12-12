import { Module } from "@nestjs/common";
import { ScorerAssignmentController } from "./scorer-assignment.controller";
import { ScorerAssignmentService } from "./scorer-assignment.service";
import { MatchLifecycleController } from "./match-lifecycle.controller";
import { MatchLifecycleService } from "./match-lifecycle.service";
import { ScoringController } from "./scoring.controller";
import { ScoringService } from "./scoring.service";
import { AuthModule } from "../auth/auth.module";
import { FixturesModule } from "../fixtures/fixtures.module";
import { RealtimeModule } from "../realtime/realtime.module";

@Module({
  imports: [AuthModule, FixturesModule, RealtimeModule],
  controllers: [ScorerAssignmentController, MatchLifecycleController, ScoringController],
  providers: [ScorerAssignmentService, MatchLifecycleService, ScoringService],
  exports: [ScoringService],
})
export class MatchesModule {}
