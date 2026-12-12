/** Typed domain errors with stable codes (KB-ENG-CODING; error-handling spec). */
export class DomainError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
    public readonly details?: object,
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export const Errors = {
  otpExpired: () => new DomainError("OTP_EXPIRED", "OTP expired — request a new one", 400),
  otpInvalid: () => new DomainError("OTP_INVALID", "Incorrect code", 400),
  otpLocked: () => new DomainError("OTP_LOCKED", "Too many attempts — request a new code", 429),
  otpRateLimited: () => new DomainError("OTP_RATE_LIMITED", "Wait before requesting another code", 429),
  otpDeliveryFailed: () => new DomainError("OTP_DELIVERY_FAILED", "Could not deliver code — retry", 502),
  unauthorized: () => new DomainError("UNAUTHORIZED", "Authentication required", 401),
  sessionExpired: () => new DomainError("SESSION_EXPIRED", "Session expired — log in again", 401),
  sessionReused: () => new DomainError("SESSION_REUSED", "Session revoked — log in again", 401),
  scorerSuperseded: () =>
    new DomainError("SCORER_SUPERSEDED", "You are no longer the active scorer for this match", 403),
  validationFailed: (fields: string[]) =>
    new DomainError("VALIDATION_FAILED", "Invalid request data", 400, { fields }),
  forbidden: () => new DomainError("FORBIDDEN", "Insufficient permissions", 403),
  notFound: (what: string) => new DomainError("NOT_FOUND", `${what} not found`, 404),
};
