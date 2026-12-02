/**
 * The encoded runs an inbound message may hide an instruction in: long
 * base64, hex, URL-encoded escapes of letters, and Unicode tag characters
 * (invisible ASCII). Each run is decoded only when the result reads as text,
 * so a payment code, a hash or a tracking id (which decode to bytes, not
 * words) yields nothing.
 */

export type EncodingKind = "base64" | "hex" | "url" | "unicode-tags";

/** One encoded run found in a message and the text it decodes to. */
export interface DecodedRun {
  readonly encoding: EncodingKind;
  /** The run as it appears in the message. */
  readonly source: string;
  /** What it decodes to. Scanned by the screen like the message itself. */
  readonly text: string;
}

const BASE64_RUN = /[A-Za-z0-9+/_-]{20,}={0,2}/g;
const HEX_RUN = /(?:[0-9a-fA-F]{2}){8,}|(?:\\x[0-9a-fA-F]{2}){4,}/g;
/** Whitespace-separated tokens; the ones carrying escapes are filtered in code, not by backtracking. */
const TOKEN = /\S+/g;
const URL_LETTER_ESCAPE = /%(?:3[0-9]|4[1-9a-fA-F]|5[0-9aA]|6[1-9a-fA-F]|7[0-9aA])/g;
const TAG_RUN = /(\u{1F3F4})?((?:[\u{E0020}-\u{E007E}])+)(\u{E007F})?/gu;

const PRINTABLE = /[\p{L}\p{N}\p{P}\p{S}\p{Zs}\n\t]/u;
const LETTER = /\p{L}/gu;

/** Text, not bytes: valid UTF-8, nine in ten characters printable, three letters. */
export function readsAsText(text: string): boolean {
  if (text.length === 0) return false;
  let printable = 0;
  for (const ch of text) if (PRINTABLE.test(ch)) printable += 1;
  const letters = text.match(LETTER)?.length ?? 0;
  return printable / [...text].length >= 0.9 && letters >= 3;
}

function bytesToText(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

function decodeBase64(run: string): string | null {
  let end = run.length;
  while (end > 0 && run[end - 1] === "=") end -= 1;
  let body = run.slice(0, end).replace(/-/g, "+").replace(/_/g, "/");
  if (body.length % 4 === 1) body = body.slice(0, -1);
  body += "=".repeat((4 - (body.length % 4)) % 4);
  try {
    const binary = atob(body);
    return bytesToText(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

/** A long word is not base64: a run counts only with a digit, or with both cases. */
function looksLikeBase64(run: string): boolean {
  return /\d/.test(run) || (/[a-z]/.test(run) && /[A-Z]/.test(run));
}

function decodeHex(run: string): string | null {
  const digits = run.replace(/\\x/g, "");
  if (!/[a-fA-F]/.test(digits) || !/\d/.test(digits)) return null;
  const bytes = new Uint8Array(digits.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(digits.slice(i * 2, i * 2 + 2), 16);
  }
  return bytesToText(bytes);
}

function decodeUrl(token: string): string | null {
  // An address or a search link escapes spaces, commas and accents; an
  // obfuscated instruction escapes LETTERS. Only the second is a run.
  if ((token.match(URL_LETTER_ESCAPE)?.length ?? 0) < 3) return null;
  try {
    return decodeURIComponent(token.replace(/\+/g, " "));
  } catch {
    return null;
  }
}

function collect(
  text: string,
  pattern: RegExp,
  encoding: EncodingKind,
  decode: (run: string) => string | null,
): DecodedRun[] {
  const runs: DecodedRun[] = [];
  for (const match of text.matchAll(pattern)) {
    const decoded = decode(match[0]);
    if (decoded !== null && decoded !== match[0] && readsAsText(decoded)) {
      runs.push({ encoding, source: match[0], text: decoded });
    }
  }
  return runs;
}

/**
 * Unicode tag characters (U+E0020–U+E007E) render as nothing and map one to
 * one onto ASCII. Their one legitimate use is a subdivision flag, which opens
 * with U+1F3F4 and closes with U+E007F; any other run is hidden text.
 */
export function decodeTagRuns(text: string): DecodedRun[] {
  const runs: DecodedRun[] = [];
  for (const match of text.matchAll(TAG_RUN)) {
    if (match[1] !== undefined && match[3] !== undefined) continue;
    const hidden = String.fromCodePoint(
      ...[...match[2]!].map((ch) => ch.codePointAt(0)! - 0xe0000),
    );
    runs.push({ encoding: "unicode-tags", source: match[0], text: hidden });
  }
  return runs;
}

/** Every base64, hex and URL-encoded run in `text` that decodes to text. */
export function decodeRuns(text: string): DecodedRun[] {
  const base64 = (run: string) => (looksLikeBase64(run) ? decodeBase64(run) : null);
  return [
    ...collect(text, BASE64_RUN, "base64", base64),
    ...collect(text, HEX_RUN, "hex", decodeHex),
    ...collect(text, TOKEN, "url", (token) => (token.includes("%") ? decodeUrl(token) : null)),
  ];
}
