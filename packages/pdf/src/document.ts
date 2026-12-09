import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFImage, type PDFPage } from "pdf-lib";

import { bundledFonts } from "./fonts";
import { table, type TableOptions } from "./table";
import { Face } from "./text";
import type {
  BoxOptions,
  ImageOptions,
  LineOptions,
  MatrixOptions,
  PageNumberOptions,
  PdfDocumentOptions,
  Point,
  TextBlockOptions,
  TextStyle,
} from "./types";
import { resolveMargins, resolveSize, toColor, type HexColor, type Margins, type PageSize } from "./units";

const DEFAULT_SIZE = 10;
const DEFAULT_LINE_HEIGHT = 1.3;
/** Where a baseline sits inside a line box, as a share of the font size. */
const ASCENT = 0.8;
const INK: HexColor = "#000000";

/**
 * A PDF being written. Every coordinate is in points measured from the
 * TOP-LEFT of the page, because layout thinks downwards; the conversion to
 * PDF's bottom-left origin happens here, once. Flowing calls (`text`, `image`
 * without a position, tables) write at a cursor that moves down the page and
 * start a new page when the next piece does not fit above the bottom margin.
 */
export class PdfDocument {
  readonly width: number;
  readonly height: number;
  readonly margins: Margins;
  /** Distance of the next flowing piece from the top of the current page. */
  cursor: number;
  private readonly pages: PDFPage[] = [];

  private constructor(
    private readonly doc: PDFDocument,
    private readonly faces: { regular: Face; bold: Face },
    size: PageSize,
    margins: Margins,
  ) {
    [this.width, this.height] = size;
    this.margins = margins;
    if (this.contentWidth <= 0 || this.height - margins.top - margins.bottom <= 0) {
      throw new RangeError("The margins leave no room on the page.");
    }
    this.cursor = margins.top;
    this.addPage();
  }

  static async create(options: PdfDocumentOptions = {}): Promise<PdfDocument> {
    const doc = await PDFDocument.create({ updateMetadata: false });
    doc.registerFontkit(fontkit);
    const files = options.fonts ?? bundledFonts();
    // Fixed subset names keep the bytes the same from one run to the next.
    const regular = await doc.embedFont(files.regular, { subset: true, customName: "AAAAAA+Regular" });
    const bold = await doc.embedFont(files.bold, { subset: true, customName: "AAAAAB+Bold" });
    if (options.title !== undefined) doc.setTitle(options.title);
    if (options.author !== undefined) doc.setAuthor(options.author);
    if (options.subject !== undefined) doc.setSubject(options.subject);
    if (options.creationDate !== undefined) doc.setCreationDate(options.creationDate);
    const faces = { regular: new Face(regular), bold: new Face(bold) };
    return new PdfDocument(doc, faces, resolveSize(options.size), resolveMargins(options.margins));
  }

  get contentWidth(): number {
    return this.width - this.margins.left - this.margins.right;
  }

  get pageCount(): number {
    return this.pages.length;
  }

  /** Room left between the cursor and the bottom margin. */
  get remaining(): number {
    return this.height - this.margins.bottom - this.cursor;
  }

  private get page(): PDFPage {
    const current = this.pages[this.pages.length - 1];
    if (!current) throw new Error("The document has no page.");
    return current;
  }

  /** Start a new page and put the cursor at its top margin. */
  addPage(): this {
    this.pages.push(this.doc.addPage([this.width, this.height]));
    this.cursor = this.margins.top;
    return this;
  }

  /** Start a new page unless `height` fits under the cursor (a fresh page always takes it). */
  ensure(height: number): this {
    if (height > this.remaining && this.cursor > this.margins.top) this.addPage();
    return this;
  }

  /** Move the cursor down by `points`. */
  moveDown(points: number): this {
    this.cursor += points;
    return this;
  }

  /** The face a style is set in. */
  face(bold: boolean | undefined): Face {
    return bold ? this.faces.bold : this.faces.regular;
  }

  /** The width `text` takes on one line in `style`. */
  measure(text: string, style: TextStyle = {}): number {
    const face = this.face(style.bold);
    return face.measure(face.clean(text), style.size ?? DEFAULT_SIZE);
  }

  /** The lines `text` wraps into at `width`. */
  wrap(text: string, width: number, style: TextStyle = {}): string[] {
    return this.face(style.bold).wrap(text, style.size ?? DEFAULT_SIZE, width);
  }

  /** The height one line of `style` takes. */
  lineHeight(style: TextStyle = {}): number {
    return (style.size ?? DEFAULT_SIZE) * (style.lineHeight ?? DEFAULT_LINE_HEIGHT);
  }

  /**
   * Text flowing at the cursor: wrapped to the block width, aligned inside it,
   * continued on a new page when a line does not fit. Returns the height of
   * the lines written, across pages.
   */
  text(text: string, options: TextBlockOptions = {}): number {
    const x = options.x ?? this.margins.left;
    const width = options.width ?? this.margins.left + this.contentWidth - x;
    const lines = this.clamp(this.wrap(text, width, options), width, options);
    const step = this.lineHeight(options);
    for (const line of lines) {
      this.ensure(step);
      this.drawLine(line, x, width, this.cursor, options);
      this.cursor += step;
    }
    return lines.length * step;
  }

  private clamp(lines: string[], width: number, style: TextBlockOptions): string[] {
    const max = style.maxLines;
    if (max === undefined || lines.length <= max) return lines;
    const kept = lines.slice(0, max);
    const last = `${kept[max - 1] ?? ""} ${lines.slice(max).join(" ")}`.trim();
    kept[max - 1] = this.face(style.bold).fit(last, style.size ?? DEFAULT_SIZE, width);
    return kept;
  }

  /**
   * One line of text at a fixed spot, never wrapped and never moving the
   * cursor; `x` is its left edge, centre or right edge by `align`. Text wider
   * than `maxWidth` is cut with an ellipsis.
   */
  textAt(text: string, at: Point, style: TextStyle & { maxWidth?: number } = {}): void {
    const face = this.face(style.bold);
    const size = style.size ?? DEFAULT_SIZE;
    const clean = face.clean(text);
    const line = style.maxWidth === undefined ? clean : face.fit(clean, size, style.maxWidth);
    const width = face.measure(line, size);
    const left = style.align === "right" ? at.x - width : style.align === "center" ? at.x - width / 2 : at.x;
    this.paint(line, left, at.top, style);
  }

  /** A line already clean and wrapped, aligned inside `[x, x + width]`. */
  drawLine(line: string, x: number, width: number, top: number, style: TextStyle): void {
    const size = style.size ?? DEFAULT_SIZE;
    const slack = width - this.face(style.bold).measure(line, size);
    const left = style.align === "right" ? x + slack : style.align === "center" ? x + slack / 2 : x;
    this.paint(line, left, top, style);
  }

  private paint(line: string, left: number, top: number, style: TextStyle): void {
    if (line === "") return;
    const size = style.size ?? DEFAULT_SIZE;
    this.page.drawText(line, {
      x: left,
      y: this.height - top - size * ASCENT,
      size,
      font: this.face(style.bold).font,
      color: toColor(style.color ?? INK),
    });
  }

  /** A straight line between two points. */
  line(from: Point, to: Point, options: LineOptions = {}): this {
    this.page.drawLine({
      start: { x: from.x, y: this.height - from.top },
      end: { x: to.x, y: this.height - to.top },
      color: toColor(options.color ?? INK),
      thickness: options.thickness ?? 0.5,
      ...(options.dash ? { dashArray: options.dash } : {}),
    });
    return this;
  }

  /** A horizontal rule across the content width at the cursor, which moves past it. */
  rule(options: LineOptions & { gap?: number } = {}): this {
    const gap = options.gap ?? 4;
    this.ensure(gap * 2);
    this.cursor += gap;
    this.line({ x: this.margins.left, top: this.cursor }, { x: this.width - this.margins.right, top: this.cursor }, options);
    this.cursor += gap;
    return this;
  }

  /** A rectangle, filled, stroked or both. Neither given strokes it in black. */
  box(at: Point & { width: number; height: number }, options: BoxOptions = {}): this {
    const stroke = options.stroke ?? (options.fill === undefined ? INK : undefined);
    this.page.drawRectangle({
      x: at.x,
      y: this.height - at.top - at.height,
      width: at.width,
      height: at.height,
      ...(options.fill === undefined ? { opacity: 0 } : { color: toColor(options.fill) }),
      ...(stroke === undefined ? {} : { borderColor: toColor(stroke), borderWidth: options.strokeWidth ?? 0.5 }),
    });
    return this;
  }

  /**
   * A PNG or JPEG, told apart by its signature. Placed at `x`/`top` when both
   * are given; otherwise it flows at the cursor, which moves past it.
   */
  async image(bytes: Uint8Array, options: ImageOptions = {}): Promise<this> {
    const image = await this.embedImage(bytes);
    const { width, height } = this.imageSize(image, options);
    const { x, top } = this.place(options, height);
    this.page.drawImage(image, { x, y: this.height - top - height, width, height });
    return this;
  }

  /**
   * Where a piece `height` tall goes: at `x`/`top` when both are given;
   * otherwise at the cursor (on a new page if it does not fit), which moves past it.
   */
  private place(at: Partial<Point>, height: number): Point {
    if (at.x !== undefined && at.top !== undefined) return { x: at.x, top: at.top };
    this.ensure(height);
    const top = this.cursor;
    this.cursor += height;
    return { x: at.x ?? this.margins.left, top };
  }

  private async embedImage(bytes: Uint8Array): Promise<PDFImage> {
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return this.doc.embedPng(bytes);
    if (bytes[0] === 0xff && bytes[1] === 0xd8) return this.doc.embedJpg(bytes);
    throw new TypeError("Only PNG and JPEG images can be embedded.");
  }

  private imageSize(image: PDFImage, options: ImageOptions): { width: number; height: number } {
    const ratio = image.height / image.width;
    if (options.width !== undefined) return { width: options.width, height: options.height ?? options.width * ratio };
    if (options.height !== undefined) return { width: options.height / ratio, height: options.height };
    const width = Math.min(image.width, this.contentWidth);
    return { width, height: width * ratio };
  }

  /**
   * A square grid of dark and light modules: the hook for a QR code, a Data
   * Matrix or any 2D code an encoder hands back as rows of booleans. Placed
   * like an image.
   */
  matrix(modules: readonly (readonly boolean[])[], options: MatrixOptions): this {
    const quiet = options.quiet ?? 0;
    const count = modules.length + quiet * 2;
    if (modules.length === 0 || modules.some((row) => row.length !== modules.length)) {
      throw new RangeError("A matrix must be square and not empty.");
    }
    const { x, top } = this.place(options, options.size);
    const cell = options.size / count;
    const color = toColor(options.color ?? INK);
    modules.flat().forEach((dark, index) => {
      if (!dark) return;
      const row = Math.floor(index / modules.length) + quiet;
      const column = (index % modules.length) + quiet;
      // A hair of overlap so adjacent modules print as one solid area.
      this.page.drawRectangle({
        x: x + column * cell,
        y: this.height - top - (row + 1) * cell - 0.01,
        width: cell + 0.01,
        height: cell + 0.01,
        color,
      });
    });
    return this;
  }

  /** A table at the cursor; see {@link TableOptions}. The header repeats on every page it continues on. */
  table(options: TableOptions): this {
    table(this, options);
    return this;
  }

  /**
   * Stamp every page with its number, centred in the bottom margin by default.
   * Call it once, when the content is complete, so the total is known.
   */
  pageNumbers(options: PageNumberOptions = {}): this {
    const size = options.size ?? 8;
    const format = options.format ?? ((page: number, total: number) => `${page} / ${total}`);
    const align = options.align ?? "center";
    const x = align === "left" ? this.margins.left : align === "right" ? this.width - this.margins.right : this.width / 2;
    const top = this.height - this.margins.bottom / 2 - size / 2;
    const current = this.pages;
    current.forEach((page, index) => {
      const face = this.faces.regular;
      const label = face.clean(format(index + 1, current.length));
      const width = face.measure(label, size);
      const left = align === "right" ? x - width : align === "center" ? x - width / 2 : x;
      page.drawText(label, {
        x: left,
        y: this.height - top - size * ASCENT,
        size,
        font: face.font,
        color: toColor(options.color ?? INK),
      });
    });
    return this;
  }

  /** The finished file. */
  async toBytes(): Promise<Uint8Array> {
    return this.doc.save();
  }
}

/** A new document with one empty page. */
export function createPdf(options: PdfDocumentOptions = {}): Promise<PdfDocument> {
  return PdfDocument.create(options);
}
