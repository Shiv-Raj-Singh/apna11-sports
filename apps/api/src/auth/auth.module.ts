import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { AuthController } from "./auth.controller";
import { OtpService } from "./otp.service";
import { SessionService } from "./session.service";
import { JwtAuthGuard } from "./jwt-auth.guard";
import { PermissionsGuard } from "./permissions.guard";
import { PermissionService } from "./permissions";
import { AssistedOtpSender, buildOtpSender, ConsoleOtpSender } from "./otp-sender";

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? "dev-jwt-secret-change-me",
      signOptions: { algorithm: "HS256" },
    }),
  ],
  controllers: [AuthController],
  providers: [
    OtpService,
    SessionService,
    JwtAuthGuard,
    PermissionsGuard,
    PermissionService,
    ConsoleOtpSender,
    AssistedOtpSender,
    {
      provide: "OTP_SENDER",
      useFactory: buildOtpSender,
      inject: [ConsoleOtpSender, AssistedOtpSender],
    },
  ],
  exports: [SessionService, JwtAuthGuard, PermissionsGuard, PermissionService],
})
export class AuthModule {}
