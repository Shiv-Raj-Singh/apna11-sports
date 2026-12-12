import { Module } from "@nestjs/common";
import { TeamsController, TournamentTeamsController, XiController } from "./teams.controller";
import { TeamsService } from "./teams.service";
import { AuthModule } from "../auth/auth.module";

@Module({
  imports: [AuthModule],
  controllers: [TeamsController, TournamentTeamsController, XiController],
  providers: [TeamsService],
})
export class TeamsModule {}
