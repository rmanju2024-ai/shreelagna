/** India-first mobile digits. Returns 12-digit 91XXXXXXXXXX or null. */
export function digitsOnly(value: string | null | undefined): string {
  return String(value ?? "").replace(/\D/g, "");
}

function isTenDigitMobile(value: string): boolean {
  return /^[6-9]\d{9}$/.test(value);
}

export function toWhatsAppNumber(value: string | null | undefined): string | null {
  let digits = digitsOnly(value);
  if (!digits) return null;
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  if (digits.length === 12 && digits.startsWith("91") && isTenDigitMobile(digits.slice(2))) return digits;
  if (digits.length === 10 && isTenDigitMobile(digits)) return `91${digits}`;
  return null;
}

export function isIndiaMobile(value: string | null | undefined): boolean {
  const n = toWhatsAppNumber(value);
  return Boolean(n && n.length === 12 && n.startsWith("91"));
}

/** Keep the form as 10 digits; strip a pasted +91 only when the value is 12 digits. */
export function indiaMobileInput(value: string): string {
  const digits = digitsOnly(value).slice(0, 12);
  if (digits.length === 12 && digits.startsWith("91") && isTenDigitMobile(digits.slice(2))) {
    return digits.slice(2);
  }
  return digits;
}

/** Shown on Save when the digits are not a valid Indian mobile. */
export function indiaMobileMessage(
  value: string | null | undefined,
  { required = true }: { required?: boolean } = {},
): string | null {
  const digits = digitsOnly(value);
  if (!digits) {
    return required ? "Enter the 10-digit mobile number used on WhatsApp." : null;
  }
  if (isIndiaMobile(value)) return null;
  if (digits.length !== 10) {
    return `This number has ${digits.length} digits. Enter a 10-digit Indian mobile starting with 6, 7, 8 or 9.`;
  }
  return "Indian mobiles start with 6, 7, 8 or 9. Check the number and tap Save again.";
}

export function indiaMobileDisplay(value: string | null | undefined): string {
  const wa = toWhatsAppNumber(value);
  return wa && wa.startsWith("91") && wa.length === 12 ? wa.slice(2) : indiaMobileInput(String(value ?? ""));
}
