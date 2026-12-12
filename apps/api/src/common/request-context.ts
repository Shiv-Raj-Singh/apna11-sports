import type { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";

declare module "express" {
  interface Request {
    traceId?: string;
  }
}

/**
 * LOG-001/002 — every request gets a traceId (honoured inbound, generated
 * otherwise), echoed on the response, and logged as one structured JSON
 * line per request. LOG-005: path only — no bodies, tokens or PII.
 */
export function requestContext(req: Request, res: Response, next: NextFunction) {
  const incoming = req.header("x-trace-id");
  const traceId = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
  req.traceId = traceId;
  res.setHeader("x-trace-id", traceId);
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    const entry = {
      level: res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
      event: "http.request",
      ts: new Date().toISOString(),
      traceId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      ms: Math.round(ms),
    };
    process.stdout.write(`${JSON.stringify(entry)}\n`);
  });
  next();
}
