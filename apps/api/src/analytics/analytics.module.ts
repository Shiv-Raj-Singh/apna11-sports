import { Module } from "@nestjs/common";
import { AnalyticsController } from "./analytics.controller";
import { VisitorRetentionService } from "./visitor-retention.service";
import { AuthModule } from "../auth/auth.module";

@Module({ imports: [AuthModule], controllers: [AnalyticsController], providers: [VisitorRetentionService] })
export class AnalyticsModule {}
