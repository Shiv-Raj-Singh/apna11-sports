/** Shared phone normalization — E.164 with +91 default for 10-digit Indian numbers. */
export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
}
