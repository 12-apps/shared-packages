import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  type PDFPage,
} from "pdf-lib";

/**
 * Read a PDF back the way a viewer would: parse the file, and for every page
 * turn its text-showing operators into characters through each font's
 * ToUnicode map. Enough for the documents this package writes (one CID font
 * per `Tf`, hex strings shown with `Tj`), not a general extractor.
 */
export interface ReadBack {
  pageCount: number;
  /** Per page, the text runs in drawing order. */
  pages: string[][];
  doc: PDFDocument;
}

function streamText(stream: unknown): string {
  if (!(stream instanceof PDFRawStream)) return "";
  return new TextDecoder("latin1").decode(decodePDFRawStream(stream).decode());
}

function hexPairs(hex: string, width: number): number[] {
  const codes: number[] = [];
  for (let at = 0; at + width <= hex.length; at += width) codes.push(Number.parseInt(hex.slice(at, at + width), 16));
  return codes;
}

function utf16(hex: string): string {
  return String.fromCharCode(...hexPairs(hex, 4));
}

function addRange(map: Map<number, string>, from: string, to: string, target: string): void {
  const start = Number.parseInt(from, 16);
  const base = utf16(target);
  const end = Number.parseInt(to, 16);
  for (let code = start; code <= end; code += 1) {
    map.set(code, base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + code - start));
  }
}

function blocks(text: string, kind: "bfrange" | "bfchar"): string {
  return (text.match(new RegExp(`begin${kind}([\\s\\S]*?)end${kind}`, "g")) ?? []).join("\n");
}

function parseCmap(text: string): Map<number, string> {
  const map = new Map<number, string>();
  for (const match of blocks(text, "bfrange").matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*<([0-9a-f]+)>/gi)) {
    addRange(map, match[1] ?? "", match[2] ?? "", match[3] ?? "");
  }
  for (const match of blocks(text, "bfchar").matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>/gi)) {
    map.set(Number.parseInt(match[1] ?? "", 16), utf16(match[2] ?? ""));
  }
  return map;
}

function fontMaps(doc: PDFDocument, page: PDFPage): Map<string, Map<number, string>> {
  const maps = new Map<string, Map<number, string>>();
  const fonts = page.node.Resources()?.lookupMaybe(PDFName.of("Font"), PDFDict);
  for (const [name, ref] of fonts?.entries() ?? []) {
    const font = doc.context.lookup(ref, PDFDict);
    const toUnicode = doc.context.lookup(font.get(PDFName.of("ToUnicode")));
    maps.set(name.asString().slice(1), parseCmap(streamText(toUnicode)));
  }
  return maps;
}

function contentOf(doc: PDFDocument, page: PDFPage): string {
  const contents = doc.context.lookup(page.node.get(PDFName.of("Contents")));
  if (contents instanceof PDFArray) {
    return contents.asArray().map((ref) => streamText(doc.context.lookup(ref))).join("\n");
  }
  return streamText(contents);
}

function pageText(doc: PDFDocument, page: PDFPage): string[] {
  const maps = fontMaps(doc, page);
  const runs: string[] = [];
  const state = { font: new Map<number, string>() };
  for (const match of contentOf(doc, page).matchAll(/\/(\S+) [\d.]+ Tf|<([0-9a-f]*)> Tj/gi)) {
    if (match[1] !== undefined) state.font = maps.get(match[1]) ?? new Map<number, string>();
    else runs.push(hexPairs(match[2] ?? "", 4).map((code) => state.font.get(code) ?? "\ufffd").join(""));
  }
  return runs;
}

export async function readBack(bytes: Uint8Array): Promise<ReadBack> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  return { pageCount: doc.getPageCount(), pages: doc.getPages().map((page) => pageText(doc, page)), doc };
}
