import { Module } from "@nestjs/common";
import { ScorerAssignmentController } from "./scorer-assignment.controller";
import { ScorerAssignmentService } from "./scorer-assignment.service";
import { MatchLifecycleController } from "./match-lifecycle.controller";
import { MatchLifecycleService } from "./match-lifecycle.service";
import { AuthModule } from "../auth/auth.module";
import { FixturesModule } from "../fixtures/fixtures.module";

@Module({
  imports: [AuthModule, FixturesModule],
  controllers: [ScorerAssignmentController, MatchLifecycleController],
  providers: [ScorerAssignmentService, MatchLifecycleService],
})
export class MatchesModule {}
