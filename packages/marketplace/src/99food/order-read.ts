import { asString, pick } from "../core/payload-read";

/** Readers for the forms 99Food writes its values in. Each answers a value or null, never a throw. */

/** What 99Food writes in place of a buyer's data it does not disclose, without its spaces. */
const MASKED = "privacyprotection";

/** Whether 99Food's mark is anywhere in the text, in any case and spacing. */
const isMasked = (text: string): boolean => text.toLowerCase().replace(/\s+/gu, "").includes(MASKED);

/** Whether 99Food marks this value hidden. A blank one only says nothing. */
export function hiddenAt(source: unknown, key: string): boolean {
  const text = asString(pick(source, key));
  return text !== null && isMasked(text);
}

/** A text 99Food disclosed: neither blank nor holding its mark, so the mark is never handed on. */
export function disclosed(source: unknown, key: string): string | null {
  const text = asString(pick(source, key));
  return text === null || isMasked(text) ? null : text;
}

/** The mark's letters, with any spaces between them. */
const MARK = new RegExp(Array.from(MASKED).join("\\s*"), "giu");

/** What a note must hold to say something: a letter, a number or an emoji. */
const SAYS = /[\p{L}\p{N}\p{Extended_Pictographic}\p{Regional_Indicator}]/u;

/**
 * A remark without 99Food's mark. Each mark becomes one space and nothing else
 * is touched: a line break, a minus sign or a dot beside it is the buyer's.
 * Null when no word, number or emoji is left, or when what stood around a mark
 * still spells it.
 */
export function withoutMark(text: string): string | null {
  if (!isMasked(text)) return text;
  const rest = text.replace(MARK, " ").trim();
  return isMasked(rest) || !SAYS.test(rest) ? null : rest;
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
