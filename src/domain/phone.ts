const PHONE_DIGITS = /^\d{6,15}$/;

export function isPhoneDigits(value: string): boolean {
  return PHONE_DIGITS.test(value);
}
