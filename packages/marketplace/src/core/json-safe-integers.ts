/**
 * `JSON.parse`, except that an integer too large for a JavaScript number
 * (beyond ±2^53 − 1) arrives as its exact decimal STRING (FUT-7702).
 *
 * A marketplace whose ids are 64-bit integers on the wire (99Food's 19-digit
 * `order_id` and `shop_id`) loses digits under `JSON.parse`: two orders could
 * read as one. Its adapter states this parse (`parseDelivery`); every other
 * adapter keeps plain `JSON.parse`. Numbers that fit, fractions and exponents
 * are left to `JSON.parse` untouched, and so is everything inside a string.
 * Throws exactly when `JSON.parse` would: the text is parsed as it came first,
 * so a body that is not JSON (an unquoted 64-bit object key included) throws
 * before any rewrite. In valid JSON a number token is always a value, so
 * quoting it keeps the text valid.
 */
export function parseJsonSafeIntegers(raw: string): unknown {
  const plain = JSON.parse(raw) as unknown;
  const rewritten = quoteUnsafeIntegers(raw);
  return rewritten === raw ? plain : (JSON.parse(rewritten) as unknown);
}

const INTEGER = /^-?(?:0|[1-9]\d*)$/;

/** The text with every unsafe integer literal outside a string wrapped in quotes. */
function quoteUnsafeIntegers(raw: string): string {
  let out = "";
  let index = 0;
  while (index < raw.length) {
    const char = raw[index]!;
    if (char === '"') {
      const end = stringEnd(raw, index);
      out += raw.slice(index, end);
      index = end;
    } else if (char === "-" || (char >= "0" && char <= "9")) {
      const end = numberEnd(raw, index);
      const token = raw.slice(index, end);
      out += unsafeInteger(token) ? `"${token}"` : token;
      index = end;
    } else {
      out += char;
      index += 1;
    }
  }
  return out;
}

/** Where the string literal opening at `start` ends (past its closing quote), or the text's end. */
function stringEnd(raw: string, start: number): number {
  let index = start + 1;
  while (index < raw.length) {
    const char = raw[index]!;
    if (char === "\\") index += 2;
    else if (char === '"') return index + 1;
    else index += 1;
  }
  return raw.length;
}

/** Where the number-like token starting at `start` ends. */
function numberEnd(raw: string, start: number): number {
  let index = start + 1;
  while (index < raw.length && /[0-9eE+\-.]/.test(raw[index]!)) index += 1;
  return index;
}

const unsafeInteger = (token: string): boolean => INTEGER.test(token) && !Number.isSafeInteger(Number(token));
