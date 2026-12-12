import { Module } from "@nestjs/common";
import { ScorerAssignmentController } from "./scorer-assignment.controller";
import { ScorerAssignmentService } from "./scorer-assignment.service";
import { AuthModule } from "../auth/auth.module";

@Module({
  imports: [AuthModule],
  controllers: [ScorerAssignmentController],
  providers: [ScorerAssignmentService],
  exports: [ScorerAssignmentService],
})
export class MatchesModule {}
