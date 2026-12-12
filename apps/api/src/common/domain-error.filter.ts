import { ArgumentsHost, Catch, ExceptionFilter } from "@nestjs/common";
import type { Response } from "express";
import { DomainError } from "./domain-error";
import { randomUUID } from "node:crypto";

/** Single DomainError -> error-contract mapper (KB-ENG-CODING). */
@Catch(DomainError)
export class DomainErrorFilter implements ExceptionFilter {
  catch(err: DomainError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const error: Record<string, unknown> = {
      code: err.code,
      message: err.message,
      traceId: randomUUID(),
    };
    if (err.details !== undefined) error.details = err.details;
    res.status(err.status).json({ ok: false, error });
  }
}
