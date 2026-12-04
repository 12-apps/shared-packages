const MAX_ERROR_BODY_BYTES = 2048;

/** Trims a body and cuts it to at most 2 KB of UTF-8; undefined when empty. */
export function trimBody(text: string): string | undefined {
  const trimmed = text.trim();
  if (trimmed === '') return undefined;
  const bytes = new TextEncoder().encode(trimmed);
  if (bytes.length <= MAX_ERROR_BODY_BYTES) return trimmed;
  const cut = new TextDecoder().decode(bytes.subarray(0, MAX_ERROR_BODY_BYTES));
  return cut.replace(/�+$/, '');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function asCode(value: unknown): string | undefined {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : undefined;
}

/** The provider's error code: `error.code`, else a top-level `code`. */
export function providerCodeOf(text: string): string | undefined {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!isRecord(parsed)) return undefined;
  const nested = isRecord(parsed.error) ? asCode(parsed.error.code) : undefined;
  return nested ?? asCode(parsed.code);
}

/** Parses a JSON response; any other body comes back as text, an empty one as undefined. */
export function parseData(text: string, contentType: string | null): unknown {
  if (text === '') return undefined;
  if (!contentType || !/json/i.test(contentType)) return text;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}
