/**
 * THE pt-BR NUMBER TEXT a numeric bound is typed in, with no renderer: the web
 * field (`data-views-number-input.tsx`) and the native one
 * (`data-views-number-input.native.tsx`) both read it, so `50,00` means fifty
 * on each. Why the field parses pt-BR itself is told at the top of the web file.
 */
import { useEffect, useState } from 'react';

/** Everything this field lets through: digits and the two separators. */
export const ALLOWED = /[^\d.,]/g;

/**
 * pt-BR text → number, or `undefined` when it is not one (yet).
 *
 * `.` is a thousands group and `,` is the decimal point, EXCEPT when a lone dot
 * is followed by one or two digits and no comma is present — `50.00` and `1.5`
 * are decimals somebody typed, while `1.234` is a thousand.
 */
export function parsePtBrNumber(text: string): number | undefined {
  const cleaned = text.replace(ALLOWED, '');
  if (cleaned === '') return undefined;
  const hasComma = cleaned.includes(',');
  const dots = cleaned.split('.').length - 1;
  const lastDot = cleaned.lastIndexOf('.');
  const dotIsDecimal =
    !hasComma && dots === 1 && cleaned.length - lastDot - 1 > 0 && cleaned.length - lastDot - 1 <= 2;
  const normalized = dotIsDecimal
    ? cleaned
    : cleaned.replace(/\./g, '').replace(',', '.');
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : undefined;
}

/**
 * A stored bound → the text the merchant reads, with a comma for the decimal
 * point.
 *
 * It takes a STRING too, and that is not defensive typing: a range restored
 * from the URL arrives as one (`?totalCents_gte=5000`). Narrowing to `number`
 * and dropping the rest emptied the field on every reload — and then the next
 * keystroke wrote a bound built from nothing.
 */
export function formatPtBrNumber(amount: number | string | undefined): string {
  if (amount == null || amount === '') return '';
  return String(amount).replace('.', ',');
}

/** The same, as a number — `undefined` when the bound is unset or unusable. */
export function boundAsNumber(amount: number | string | undefined): number | undefined {
  if (amount == null || amount === '') return undefined;
  const parsed = typeof amount === 'number' ? amount : Number(amount);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/** Props of a numeric bound field, shared by the web and the native renderer. */
export interface NumberBoundInputProps {
  label: string;
  /** The applied bound. A range restored from the URL hands this over as a string. */
  value: number | string | undefined;
  /** Rendered as a start adornment ("R$"), not parsed out of the text. */
  unit?: string;
  onChange: (bound: number | undefined) => void;
  testId: string;
  /**
   * Take the width of the cell it sits in rather than its own 140px, so a
   * pair in a panel splits the row equally (FUT-4144 UI review round 2).
   */
  fill?: boolean;
}

/** What {@link useNumberBoundText} hands a renderer. */
export interface NumberBoundText {
  /** The text the field shows: what was typed, not a reformatted bound. */
  text: string;
  /** Feed every typed value here (the field's change). */
  enter: (typed: string) => void;
  /** Call on blur. */
  leave: () => void;
}

/**
 * The text a numeric bound field holds, and how typing and leaving move the
 * bound. One rule for both renderers (ADR 0497).
 */
export function useNumberBoundText(
  value: number | string | undefined,
  onChange: (bound: number | undefined) => void,
): NumberBoundText {
  const applied = boundAsNumber(value);
  const [text, setText] = useState(() => formatPtBrNumber(value));

  // Re-sync only when the applied bound moved somewhere the text does not
  // already mean — a "Limpar", a saved view. Comparing through the PARSE rather
  // than the string keeps `50,` and `50,00` from being rewritten mid-edit.
  useEffect(() => {
    setText((current) => (parsePtBrNumber(current) === applied ? current : formatPtBrNumber(applied)));
  }, [applied]);

  const enter = (typed: string): void => {
    // Reject the characters rather than silently dropping them AFTER
    // parsing — a letter should not move the number.
    const next = typed.replace(ALLOWED, '');
    setText(next);
    const amount = parsePtBrNumber(next);
    // A bare separator (`50,`) parses to nothing yet; leave the applied
    // bound alone rather than clearing it half-way through a decimal.
    if (next === '') return onChange(undefined);
    if (amount !== undefined) onChange(amount);
  };

  // Blur TIDIES, it does not rewrite. Text that already means the applied
  // bound is left exactly as typed — `20`, `17,50` and `1.234,56` all stay
  // — and only something that does not (`50,,`) snaps back.
  //
  // Padding the field to the chip's precision was tried and is worse than
  // the mismatch it closed: settling `20` to `20,00` means the next edit
  // starts from text the merchant did not write, so appending a digit to
  // make it 200 produces `20,000`, which parses back to 20. The filter then
  // ignores the keystroke, which is exactly the "não funciona" this whole
  // control exists to end. An input must hold what was typed into it; the
  // CHIP is where the applied window gets written in full.
  const leave = (): void =>
    setText((current) => (parsePtBrNumber(current) === applied ? current : formatPtBrNumber(applied)));

  return { text, enter, leave };
}
