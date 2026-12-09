import { readFileSync } from "node:fs";

/**
 * The bundled typeface: Noto Sans, regular and bold (SIL Open Font License,
 * `./fonts/OFL.txt`). It covers Basic Latin, Latin-1 and Latin Extended A/B,
 * Greek, Cyrillic, general punctuation and the currency signs, so accented
 * Western European text sets whole. Read once from the package and embedded
 * as a SUBSET per document: nothing is fetched, and a file carries only the
 * glyphs it uses.
 */
export interface FontFiles {
  regular: Uint8Array;
  bold: Uint8Array;
}

let cached: FontFiles | undefined;

function read(name: string): Uint8Array {
  return new Uint8Array(readFileSync(new URL(`./fonts/${name}`, import.meta.url)));
}

/** The bundled Noto Sans files, read on first use. */
export function bundledFonts(): FontFiles {
  cached ??= { regular: read("NotoSans-Regular.ttf"), bold: read("NotoSans-Bold.ttf") };
  return cached;
}
