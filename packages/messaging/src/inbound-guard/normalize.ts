/**
 * `normalizeInbound` — the one view of an untrusted message every later step
 * reads. It removes what renders as nothing (zero-width, bidi and control
 * characters, Unicode tags), applies NFKC (full-width and styled letters
 * become plain ones), folds Cyrillic and Greek look-alikes inside words that
 * are spoofing Latin, and decodes obvious encoded runs into extra views the
 * screen also scans. Pure: no I/O, no clock, no randomness.
 */

import { decodeRuns, decodeTagRuns, type DecodedRun } from "./decode";

export type { DecodedRun, EncodingKind } from "./decode";

/** How deep a decoded run is itself decoded (base64 inside base64). */
const MAX_DECODE_DEPTH = 2;

export interface NormalizedInbound {
  /** The message exactly as received. */
  readonly original: string;
  /** Invisibles stripped, NFKC, look-alikes folded, line breaks unified. What an agent may be shown. */
  readonly text: string;
  /** `text` lower-cased, accents removed, whitespace collapsed. What the rules match. */
  readonly folded: string;
  /** Encoded runs that decode to text, at any depth up to two. */
  readonly decoded: readonly DecodedRun[];
  /** Invisible characters removed that have no innocent reading (emoji joiners are not counted). */
  readonly invisibles: number;
  /** Words written with look-alike letters from another script, or styled letters. */
  readonly lookAlikes: number;
}

// Each Cyrillic or Greek letter on the left is drawn like the Latin one at the
// same index on the right.
const LOOK_ALIKE_FROM = "аеорсухіјѕԁһӏԛԝɡАВЕКМНОРСТХУІЈЅαοιкνρτυχΑΒΕΖΗΙΚΜΝΟΡΤΥΧ";
const LOOK_ALIKE_TO = "aeopcyxijsdhlqwgABEKMHOPCTXYIJSaoikvptuxABEZHIKMNOPTYX";
const LOOK_ALIKE = new Map(
  [...LOOK_ALIKE_FROM].map((ch, i) => [ch, [...LOOK_ALIKE_TO][i]!] as const),
);

const LINE_BREAKS = /\r\n|[\r\u0085\u2028\u2029]/g;
// Matching control characters and lone combining marks is this regex's whole job.
const INVISIBLE =
  // eslint-disable-next-line no-control-regex, no-misleading-character-class
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u0084\u0086-\u009F\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF9-\uFFFB]|[\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu;
/** Joiners and emoji presentation selectors are how emoji are spelled. */
const EMOJI_GLUE = new Set(["\u200D", "\uFE0E", "\uFE0F"]);
const TAG_CHAR = /^[\u{E0000}-\u{E007F}]$/u;
const WORD_CHAR = /[\p{L}\p{N}]/u;
const STYLED_LETTER = /[\uFF01-\uFF5E\u2460-\u24FF\u{1D400}-\u{1D7FF}\u{1F130}-\u{1F189}]/gu;
const WORD = /[\p{L}\p{M}]+/gu;
const LATIN = /[a-z]/i;

function isSuspiciousInvisible(ch: string, before: string, after: string): boolean {
  if (TAG_CHAR.test(ch)) return false; // counted through the decoded tag run instead
  if (!EMOJI_GLUE.has(ch)) return true;
  // A joiner between two letters is splitting a word, not gluing an emoji.
  return WORD_CHAR.test(before) && WORD_CHAR.test(after);
}

function stripInvisibles(text: string): { text: string; count: number } {
  let count = 0;
  const stripped = text.replace(INVISIBLE, (ch, offset: number, whole: string) => {
    const before = whole.slice(Math.max(0, offset - 1), offset);
    const after = whole.slice(offset + ch.length, offset + ch.length + 1);
    if (isSuspiciousInvisible(ch, before, after)) count += 1;
    return "";
  });
  return { text: stripped, count };
}

/**
 * A word is folded when it mixes Latin with look-alikes, or when every letter
 * in it is a look-alike (a Latin word typed entirely in Cyrillic). A real
 * Russian or Greek word has letters with no Latin twin and is left alone.
 */
function foldLookAlikes(text: string): { text: string; count: number } {
  let count = 0;
  const folded = text.replace(WORD, (word) => {
    const letters = [...word];
    const spoofed = letters.filter((ch) => LOOK_ALIKE.has(ch)).length;
    if (spoofed === 0) return word;
    if (!LATIN.test(word) && spoofed !== letters.length) return word;
    count += 1;
    return letters.map((ch) => LOOK_ALIKE.get(ch) ?? ch).join("");
  });
  return { text: folded, count };
}

/** Lower case, no accents, one space between words: the text the rules read. */
export function foldForMatching(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeAt(original: string, depth: number): NormalizedInbound {
  const tagRuns = decodeTagRuns(original);
  const unified = original.replace(LINE_BREAKS, "\n");
  const invisible = stripInvisibles(unified);
  const styled = invisible.text.match(STYLED_LETTER)?.length ?? 0;
  const lookAlike = foldLookAlikes(invisible.text.normalize("NFKC"));
  const text = lookAlike.text;
  const runs = depth <= MAX_DECODE_DEPTH ? [...tagRuns, ...decodeRuns(text)] : [];
  // A decoded run is cleaned like the message (it may hide look-alikes of its
  // own), and its own runs are decoded once more.
  const decoded = runs.flatMap((run) => {
    const inner = normalizeAt(run.text, depth + 1);
    return [{ ...run, text: inner.text }, ...inner.decoded];
  });
  return {
    original,
    text,
    folded: foldForMatching(text),
    decoded,
    invisibles: invisible.count,
    lookAlikes: lookAlike.count + (styled >= 3 ? 1 : 0),
  };
}

/** Normalize one untrusted inbound message. Never throws. */
export function normalizeInbound(text: string): NormalizedInbound {
  return normalizeAt(text, 1);
}
