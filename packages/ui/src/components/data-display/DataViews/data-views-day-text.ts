/**
 * THE TEXT OF A DAY FIELD, WITHOUT THE FIELD: the mask, the parser and the state
 * of one typed bound. Both renderers read it (`data-views-day-input.tsx` and
 * its `.native` twin), so `31/02/2026` is refused by one rule and not by two.
 */
import { useEffect, useState } from 'react';

/**
 * THE MASK IS THE ORDER, and everything here reads it.
 *
 * The placeholder a host supplies (`copy.filters.dayMask` — `dd/mm/aaaa` for
 * pt-BR, `mm/dd/yyyy` for en-US) is not decoration: it tells the reader which
 * segment comes first. Everything below therefore derives the segment order
 * FROM that same string, so the shape on screen and the shape the parser
 * expects cannot disagree.
 *
 * They did disagree, and the failure was silent in the worst direction. The
 * mask/parse pair was hardcoded day-first (the `Br` in the old names was
 * accurate) while the placeholder followed the copy pack — so under `en-US` the
 * field ASKED for `mm/dd/yyyy`, and a reader who typed exactly that got a day
 * of 12 and a month of 31, which is not a date, which commits nothing. No
 * error, no filter, a full list that reads like an answer. The en-US pack's own
 * comment already said the mask "is the shape that gets a date entered
 * backwards"; nothing enforced it.
 */

/** What one segment of a mask is, and how many digits it takes. */
type DaySegment = 'year' | 'month' | 'day';
const SEGMENT_WIDTH: Readonly<Record<DaySegment, number>> = { year: 4, month: 2, day: 2 };

/**
 * The segments a mask asks for, in its own order.
 *
 * Keyed on each token's FIRST letter so one rule covers every spelling a host
 * might use — `aaaa`/`yyyy` for the year, `mm` for the month, `dd`/`tt` for the
 * day. An unreadable mask falls back to day-first rather than throwing: this
 * runs on every keystroke, and a field that renders is recoverable where one
 * that crashes the grid is not.
 */
function segmentsOf(mask: string): readonly DaySegment[] {
  const tokens = mask.split(/[^A-Za-z]+/).filter(Boolean);
  if (tokens.length !== 3) return ['day', 'month', 'year'];
  const segments = tokens.map((token): DaySegment => {
    const head = token.slice(0, 1).toLowerCase();
    if (head === 'y' || head === 'a') return 'year';
    return head === 'm' ? 'month' : 'day';
  });
  // A mask naming the same segment twice describes no date. Fall back rather
  // than build a parser that can never succeed.
  return new Set(segments).size === 3 ? segments : ['day', 'month', 'year'];
}

/** The separator the mask uses, defaulting to `/`. */
const separatorOf = (mask: string): string => mask.replace(/[A-Za-z]/g, '').slice(0, 1) || '/';

/** `AAAA-MM-DD` (the wire) → the mask's own order (what the reader sees). */
export function isoToMasked(iso: string, mask: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!parts) return '';
  const value: Record<DaySegment, string> = {
    year: parts[1] as string,
    month: parts[2] as string,
    day: parts[3] as string,
  };
  return segmentsOf(mask)
    .map((segment) => value[segment])
    .join(separatorOf(mask));
}

/**
 * The mask's order → `AAAA-MM-DD`, but ONLY for a day that exists.
 *
 * `31/02/2026` parses fine as three numbers and is not a date, and `Date` would
 * silently roll it into March rather than reject it — so the round trip through
 * UTC is the check: if the month or day comes back changed, the input was not a
 * day.
 */
export function maskedToIso(text: string, mask: string): string {
  const segments = segmentsOf(mask);
  const digits = text.replace(/\D/g, '');
  if (digits.length !== 8) return '';
  const value = {} as Record<DaySegment, string>;
  let cursor = 0;
  for (const segment of segments) {
    value[segment] = digits.slice(cursor, cursor + SEGMENT_WIDTH[segment]);
    cursor += SEGMENT_WIDTH[segment];
  }
  const year = Number(value.year);
  const month = Number(value.month);
  const day = Number(value.day);
  if (year < 1000) return '';
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return '';
  return `${value.year}-${value.month}-${value.day}`;
}

/**
 * Digits only, capped at the mask's width, with the separators put back as you
 * type.
 *
 * Deriving the whole string from the digits — rather than editing the text in
 * place — is what makes backspace behave. Four digits of `dd/mm/aaaa` render as
 * `06/08`, not `06/08/`, so deleting the first digit of the year removes the
 * trailing separator with it instead of leaving a dead keystroke that changes
 * nothing.
 */
export function maskDate(raw: string, mask: string): string {
  const segments = segmentsOf(mask);
  const separator = separatorOf(mask);
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  const out: string[] = [];
  let cursor = 0;
  for (const segment of segments) {
    if (cursor >= digits.length) break;
    out.push(digits.slice(cursor, cursor + SEGMENT_WIDTH[segment]));
    cursor += SEGMENT_WIDTH[segment];
  }
  return out.join(separator);
}

/** A wire day on its own, as a paste or an autofill delivers it: `2026-10-01`. */
const ISO_DAY = /^\s*(\d{4}-\d{2}-\d{2})\s*$/;

/**
 * What the field shows for whatever arrived — typed, pasted, autofilled.
 *
 * A whole ISO day (`AAAA-MM-DD`) is READ AS THAT DAY and written in the mask's
 * order. Through `maskDate` alone it is eight digits taken day-first, so a
 * pasted `2026-10-01` came out as `20/26/1001` (FUT-4144). Anything else is
 * masked exactly as typing always was, so the typed and pasted forms of one day
 * land on the same text.
 */
export function readDayText(raw: string, mask: string): string {
  const iso = ISO_DAY.exec(raw)?.[1];
  const masked = iso ? isoToMasked(iso, mask) : '';
  return masked || maskDate(raw, mask);
}

/**
 * Whether `text` is a WHOLE day that does not exist — `31/02/2026`. A partial
 * entry is not impossible, only unfinished, and is never flagged.
 */
export function isImpossibleDay(text: string, mask: string): boolean {
  return text.replace(/\D/g, '').length === 8 && maskedToIso(text, mask) === '';
}

/** What {@link useDayText} hands the field: its text, its verdict and the ways it moves. */
export interface DayText {
  text: string;
  impossible: boolean;
  /** Whatever now stands in the field, typed or autofilled. */
  enter: (raw: string) => void;
  /** A paste. `false` when it is no whole ISO day: the field's own paste goes on. */
  paste: (pasted: string) => boolean;
  /** The field was left. */
  leave: () => void;
}

/** The typed text of one bound, kept apart from the APPLIED bound it may commit. */
export function useDayText(
  applied: string,
  mask: string,
  onChange: (bound: string | undefined) => void,
  judgesImpossible: boolean,
): DayText {
  const [text, setText] = useState(() => isoToMasked(applied, mask));
  const impossible = judgesImpossible && isImpossibleDay(text, mask);

  // Emptying clears the bound. A COMPLETE day applies it. A partial (or an
  // impossible) one does NEITHER — it leaves whatever is applied alone, so
  // typing is never fought and a half-typed year never reaches the backend.
  const enter = (raw: string): void => {
    const next = readDayText(raw, mask);
    setText(next);
    if (next === '') return onChange(undefined);
    const iso = maskedToIso(next, mask);
    if (iso) onChange(iso);
  };

  // The bound is the APPLIED filter; `text` is what is being typed. Re-sync only
  // when the applied value moved somewhere the text does not already mean — a
  // "Limpar", a saved view, the other pill resetting the pair. Without that
  // guard the field's own write bounces straight back mid-edit and resets the
  // caret, which is the native control's worst habit reproduced by hand.
  //
  // "Already means" is a REAL day equal to the bound, or an empty field for an
  // open bound. An impossible day parses to `''` too, so a bare comparison let
  // a "Limpar" (applied → `''`) keep `31/02/2026` on screen, red, over a filter
  // that had just been cleared.
  useEffect(() => {
    setText((current) => {
      const iso = maskedToIso(current, mask);
      const means = (iso !== '' || current === '') && iso === applied;
      return means ? current : isoToMasked(applied, mask);
    });
  }, [applied, mask]);

  return {
    text,
    impossible,
    enter,
    // A pasted ISO day REPLACES the field whatever it held: inserted at the
    // caret into existing digits it would be read as more digits, and the
    // `maxLength` would cut a padded one before `onChange` ever saw it.
    paste: (pasted) => {
      if (!ISO_DAY.test(pasted)) return false;
      enter(pasted);
      return true;
    },
    // Leaving a half-typed date on screen would show a filter the list is not
    // actually using. On blur the field snaps back to what IS applied; a
    // complete date already equals it, so this only ever tidies. An impossible
    // day the field is SAYING is impossible stays, with its message: snapping
    // it back is the silent forgetting FUT-4144 removed.
    leave: () => {
      if (!impossible) setText(isoToMasked(applied, mask));
    },
  };
}
