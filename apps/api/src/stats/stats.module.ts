import { forwardRef, Module } from "@nestjs/common";
import { MatchesModule } from "../matches/matches.module";
import { AuthModule } from "../auth/auth.module";
import { StatsController } from "./stats.controller";
import { StatsService } from "./stats.service";

@Module({
  imports: [forwardRef(() => MatchesModule), AuthModule],
  controllers: [StatsController],
  providers: [StatsService],
  exports: [StatsService],
})
export class StatsModule {}
