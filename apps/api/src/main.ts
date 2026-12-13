import "reflect-metadata";
import "dotenv/config";
import { NestFactory } from "@nestjs/core";
import { ValidationPipe } from "@nestjs/common";
import cookieParser from "cookie-parser";
import { json, urlencoded } from "express";
import type { NextFunction, Request, Response } from "express";
import { AppModule } from "./app.module";
import { DomainErrorFilter } from "./common/domain-error.filter";
import { Errors } from "./common/domain-error";
import { requestContext } from "./common/request-context";
import { rateLimit } from "./common/rate-limit";

async function bootstrap() {
  if (process.env.NODE_ENV === "production" && !process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET must be set in production");
  }
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  // TOURNAMENT-012/PLAYER-011: base64 image payloads need headroom past
  // the 100KB default — 2MB covers a 480KB webp (plus a safety margin).
  app.use(json({ limit: "2mb" }));
  app.use(urlencoded({ extended: true, limit: "2mb" }));
  // ANLY-001: real client IP sits in X-Forwarded-For behind Render/Vercel
  app.getHttpAdapter().getInstance().set("trust proxy", true);
  app.setGlobalPrefix("api/v1");
  app.use(cookieParser());
  // CORS before the limiters — a throttled request must still carry
  // Access-Control headers or the browser hides the real status.
  app.enableCors({
    origin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
    credentials: true,
  });
  // LOG-002: traceId on every request before any route handling
  app.use(requestContext);
  // SEC-004: write endpoints rate limited; OTP gets a stricter per-IP cap
  app.use("/api/v1/auth/otp/request", rateLimit({ windowMs: 10 * 60 * 1000, max: 10 }));
  app.use("/api/v1/auth/register", rateLimit({ windowMs: 10 * 60 * 1000, max: 10 }));
  app.use("/api/v1/auth/register/verify", rateLimit({ windowMs: 10 * 60 * 1000, max: 20 }));
  app.use("/api/v1/auth/register/status", rateLimit({ windowMs: 10 * 60 * 1000, max: 30 }));
  app.use("/api/v1/auth/register/resubmit-payment", rateLimit({ windowMs: 10 * 60 * 1000, max: 10 }));
  app.use("/api/v1/auth/login", rateLimit({ windowMs: 10 * 60 * 1000, max: 20 }));
  app.use("/api/v1/auth/password", rateLimit({ windowMs: 10 * 60 * 1000, max: 15 }));
  app.use("/api/v1/analytics/visit", rateLimit({ windowMs: 60 * 1000, max: 30 }));
  const writesOnly = rateLimit({ windowMs: 60 * 1000, max: 60 });
  app.use((req: Request, res: Response, next: NextFunction) =>
    req.method === "GET" || req.method === "HEAD" ? next() : writesOnly(req, res, next),
  );
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      // SPEC-ERRORS: every non-2xx uses the one error envelope
      exceptionFactory: (errors) =>
        Errors.validationFailed(
          errors.flatMap((e) =>
            Object.values(e.constraints ?? { value: `${e.property}: invalid` }),
          ),
        ),
    }),
  );
  app.useGlobalFilters(new DomainErrorFilter());
  const port = Number(process.env.PORT ?? 4000);
  await app.listen(port);
}
void bootstrap();
