import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { RealtimeService } from "./realtime.service";
import { PublicGateway } from "./public.gateway";
import { ScorerGateway } from "./scorer.gateway";

@Module({
  imports: [AuthModule],
  providers: [RealtimeService, PublicGateway, ScorerGateway],
  exports: [RealtimeService],
})
export class RealtimeModule {}
