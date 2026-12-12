import { ArgumentsHost, Catch, ExceptionFilter } from "@nestjs/common";
import type { Response } from "express";
import { DomainError } from "./domain-error";
import { randomUUID } from "node:crypto";

/** Single DomainError -> error-contract mapper (KB-ENG-CODING). */
@Catch(DomainError)
export class DomainErrorFilter implements ExceptionFilter {
  catch(err: DomainError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    res.status(err.status).json({
      ok: false,
      error: { code: err.code, message: err.message, traceId: randomUUID() },
    });
  }
}
