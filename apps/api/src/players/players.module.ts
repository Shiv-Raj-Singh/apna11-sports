import { Module } from "@nestjs/common";
import { PlayersController, RegistrationsController } from "./players.controller";
import { PlayersService } from "./players.service";
import { AuthModule } from "../auth/auth.module";

@Module({
  imports: [AuthModule],
  controllers: [PlayersController, RegistrationsController],
  providers: [PlayersService],
})
export class PlayersModule {}
