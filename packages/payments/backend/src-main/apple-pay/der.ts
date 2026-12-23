/**
 * A minimal ASN.1 BER/DER reader (FUT-5370) — just enough to walk the PKCS#7
 * signature of an Apple Pay payment token and the extensions of an X.509
 * certificate, so the package keeps its no-runtime-dependency rule.
 *
 * Reads tags of one byte (every tag these structures use), definite lengths of
 * up to four bytes, and BER's indefinite length (Apple's outer `ContentInfo`
 * may use it), terminated by an end-of-contents `00 00`.
 */

export interface DerNode {
  tag: number;
  /** Offset of the tag byte in the source buffer. */
  start: number;
  /** Offset of the first content byte. */
  contentStart: number;
  /** Offset just past the content (before the end-of-contents of an indefinite length). */
  contentEnd: number;
  /** Offset just past the whole element. */
  end: number;
  source: Uint8Array;
}

export class DerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DerError';
  }
}

const CONSTRUCTED = 0x20;
/** Nested deeper than this is not a structure Apple sends. */
const MAX_DEPTH = 32;

/** Read the element starting at `offset`. */
export function readDer(source: Uint8Array, offset = 0, depth = 0): DerNode {
  if (depth > MAX_DEPTH) throw new DerError('Nested too deeply');
  if (offset + 2 > source.length) throw new DerError('Truncated element');
  const tag = source[offset]!;
  if ((tag & 0x1f) === 0x1f) throw new DerError('Multi-byte tags are not supported');
  if (source[offset + 1] === 0x80) return indefinite(source, offset, tag, depth);
  const { length, contentStart } = definiteLength(source, offset + 1);
  const end = contentStart + length;
  if (end > source.length) throw new DerError('Element runs past the buffer');
  return { tag, start: offset, contentStart, contentEnd: end, end, source };
}

/** A definite length at `at` (short or long form) and where the content starts. */
function definiteLength(source: Uint8Array, at: number): { length: number; contentStart: number } {
  const first = source[at]!;
  if ((first & 0x80) === 0) return { length: first, contentStart: at + 1 };
  const bytes = first & 0x7f;
  if (bytes === 0 || bytes > 4) throw new DerError('Unsupported length');
  let length = 0;
  for (let index = 1; index <= bytes; index += 1) length = length * 256 + source[at + index]!;
  return { length, contentStart: at + 1 + bytes };
}

/** A BER indefinite-length element: its children, up to the end-of-contents `00 00`. */
function indefinite(source: Uint8Array, offset: number, tag: number, depth: number): DerNode {
  if ((tag & CONSTRUCTED) === 0) throw new DerError('Indefinite length on a primitive element');
  const contentStart = offset + 2;
  let cursor = contentStart;
  while (!(source[cursor] === 0 && source[cursor + 1] === 0)) {
    if (cursor >= source.length) throw new DerError('Unterminated indefinite length');
    cursor = readDer(source, cursor, depth + 1).end;
  }
  return { tag, start: offset, contentStart, contentEnd: cursor, end: cursor + 2, source };
}

/** The elements inside a constructed element. */
export function childrenOf(node: DerNode): DerNode[] {
  if ((node.tag & CONSTRUCTED) === 0) throw new DerError('A primitive element has no children');
  const children: DerNode[] = [];
  let cursor = node.contentStart;
  while (cursor < node.contentEnd) {
    const child = readDer(node.source, cursor);
    children.push(child);
    cursor = child.end;
  }
  return children;
}

/** The element's whole encoding (tag, length and content). */
export function bytesOf(node: DerNode): Uint8Array {
  return node.source.subarray(node.start, node.end);
}

/** The element's content bytes. */
export function contentOf(node: DerNode): Uint8Array {
  return node.source.subarray(node.contentStart, node.contentEnd);
}

/** The child at `index`, or a refusal naming what was expected. */
export function childAt(node: DerNode, index: number, expectedTag?: number): DerNode {
  const child = childrenOf(node)[index];
  if (!child) throw new DerError(`Missing element ${index}`);
  if (expectedTag !== undefined && child.tag !== expectedTag) throw new DerError(`Unexpected tag 0x${child.tag.toString(16)} at ${index}`);
  return child;
}

/** An OBJECT IDENTIFIER's dotted form. */
export function oidOf(node: DerNode): string {
  if (node.tag !== 0x06) throw new DerError('Not an OBJECT IDENTIFIER');
  const bytes = contentOf(node);
  if (bytes.length === 0) throw new DerError('Empty OBJECT IDENTIFIER');
  const parts: number[] = [Math.floor(bytes[0]! / 40), bytes[0]! % 40];
  let value = 0;
  for (const byte of bytes.subarray(1)) {
    value = value * 128 + (byte & 0x7f);
    if ((byte & 0x80) === 0) {
      parts.push(value);
      value = 0;
    }
  }
  return parts.join('.');
}
