// Phone numbers from anywhere: "010-1234-5678", "+81 90-1234-5678", "+1 (403) 555-0123".
// The database applies the same rule (book_course in scripts/booking_rpc.sql) — change both together.

export const PHONE_PATTERN = /^\+?[0-9 ()-]+$/;
export const PHONE_MIN_DIGITS = 7;
export const PHONE_MAX_DIGITS = 15;
export const PHONE_MAX_LENGTH = 30;

export function isValidPhone(value: string): boolean {
  const phone = value.trim();
  if (phone.length > PHONE_MAX_LENGTH || !PHONE_PATTERN.test(phone)) return false;
  const digits = phone.replace(/[^0-9]/g, '').length;
  return digits >= PHONE_MIN_DIGITS && digits <= PHONE_MAX_DIGITS;
}
