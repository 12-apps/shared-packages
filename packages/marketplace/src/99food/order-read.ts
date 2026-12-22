import { asString, pick } from "../core/payload-read";

/** Readers for the forms 99Food writes its values in. Each answers a value or null, never a throw. */

/** What 99Food writes in place of a buyer's data it does not disclose. */
const MASKED = "privacy protection";

/** A text 99Food disclosed: neither blank nor masked. */
export function disclosed(source: unknown, key: string): string | null {
  const text = asString(pick(source, key));
  return text === null || text.toLowerCase() === MASKED ? null : text;
}

/** An amount: 99Food states money in integer cents already, so it is never multiplied. */
export function centsAt(source: unknown, key: string): number | null {
  const value = pick(source, key);
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

/** A moment in unix seconds; 0 is 99Food's "not yet". */
export function momentAt(source: unknown, key: string): Date | null {
  const seconds = centsAt(source, key);
  const moment = new Date((seconds ?? 0) * 1000);
  return seconds === null || seconds === 0 || Number.isNaN(moment.getTime()) ? null : moment;
}

/** A small code (`status`, `delivery_type`, `pay_channel`), or null. */
export function codeAt(source: unknown, key: string): number | null {
  const value = pick(source, key);
  return typeof value === "number" && Number.isSafeInteger(value) ? value : null;
}

/** A list, or an empty one when the value is anything else. */
export function listAt(source: unknown, key: string): readonly unknown[] {
  const value = pick(source, key);
  return Array.isArray(value) ? value : [];
}
