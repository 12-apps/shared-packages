/** The longest address a mailbox can take (RFC 5321 path limit). */
const MAX_EMAIL_LENGTH = 254;
const WHITESPACE = /\s/;

/**
 * Whether `value` reads as an e-mail address: one `@`, a non-empty local part,
 * and a domain holding a `.` that neither starts nor ends it; no whitespace.
 *
 * Linear on purpose: the regex it replaces (`^[^\s@]+@[^\s@]+\.[^\s@]+$`)
 * backtracks polynomially on input like `!@!.` + `!.` repeated (CodeQL
 * js/polynomial-redos), and an invite's address is the caller's input.
 */
export function isEmailAddress(value: string): boolean {
  if (value.length === 0 || value.length > MAX_EMAIL_LENGTH) return false;
  if (WHITESPACE.test(value)) return false;
  const at = value.indexOf('@');
  if (at <= 0 || at !== value.lastIndexOf('@')) return false;
  const domain = value.slice(at + 1);
  return domain.includes('.') && !domain.startsWith('.') && !domain.endsWith('.');
}
