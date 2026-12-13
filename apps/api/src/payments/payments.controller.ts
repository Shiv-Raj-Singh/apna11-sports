import { Body, Controller, Get, Headers, HttpCode, Post, Req, UseGuards } from "@nestjs/common";
import { IsIn, IsOptional, IsString, MaxLength } from "class-validator";
import { PrismaService } from "../prisma/prisma.service";
import { JwtAuthGuard, requireUserId, type AuthedRequest } from "../auth/jwt-auth.guard";
import { Errors } from "../common/domain-error";
import { createHmac } from "node:crypto";

const TOURNAMENT_FEE_PAISE = 300; // FEE-009: ₹3 per tournament beyond the organizer's included capability

class PaymentRequestDto {
  @IsIn(["tournament"]) action!: "tournament";
  @IsIn(["cash", "upi_qr"]) method!: "cash" | "upi_qr";
  @IsString() @MaxLength(120) @IsOptional() refNote?: string;
}

class PhonePeCheckoutDto {
  @IsString() paymentRequestId!: string;
}

/**
 * FEE-003/007/008: payment collection for activation + tournament fees.
 * cash + direct UPI QR are live; PhonePe PG is flagged OFF (D-018).
 */
@Controller("payments")
export class PaymentsController {
  constructor(private readonly prisma: PrismaService) {}

  /** FEE-008: own requests + status. */
  @Get("mine")
  @UseGuards(JwtAuthGuard)
  async mine(@Req() req: AuthedRequest) {
    const rows = await this.prisma.paymentRequest.findMany({
      where: { userId: requireUserId(req) },
      orderBy: { createdAt: "desc" },
    });
    return { ok: true, data: rows };
  }

  /** FEE-009: extra-tournament fee request (₹3). Account fees are created
   * inside the register flow instead. Collapses duplicate pending (FEE-008.1). */
  @Post("request")
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  async request(@Req() req: AuthedRequest, @Body() dto: PaymentRequestDto) {
    const userId = requireUserId(req);
    const existing = await this.prisma.paymentRequest.findFirst({
      where: { userId, action: dto.action, status: "pending" },
    });
    if (existing) return { ok: true, data: existing };
    const pr = await this.prisma.paymentRequest.create({
      data: {
        userId,
        action: dto.action,
        amountPaise: TOURNAMENT_FEE_PAISE,
        method: dto.method,
        refNote: dto.refNote ?? null,
      },
    });
    return { ok: true, data: pr };
  }

  /** FEE-007 PhonePe PG — evaluation stub. OFF until merchant onboarding
   * is confirmed (D-018); returns 503 otherwise. */
  @Post("phonepe/checkout")
  @UseGuards(JwtAuthGuard)
  @HttpCode(200)
  async phonepeCheckout(@Body() dto: PhonePeCheckoutDto) {
    void dto;
    if (process.env.PHONEPE_ENABLED !== "true") throw Errors.paymentGatewayDisabled();
    // When enabled: create payment via PhonePe PG API with merchantId/key
    // from env, redirectUrl back to the app. Intentionally unreachable now.
    throw Errors.paymentGatewayDisabled();
  }

  /** PhonePe server webhook — flag-gated, checksum-verified. */
  @Post("phonepe/webhook")
  @HttpCode(200)
  async phonepeWebhook(@Headers("x-verify") xVerify: string | undefined) {
    if (process.env.PHONEPE_ENABLED !== "true") throw Errors.paymentGatewayDisabled();
    const salt = process.env.PHONEPE_SALT_KEY;
    if (!salt || !xVerify) throw Errors.forbidden();
    // Verification requires the raw base64 body; kept as a flagged stub
    // until merchant onboarding supplies real credentials (D-018).
    void createHmac("sha256", salt);
    throw Errors.paymentGatewayDisabled();
  }
}
