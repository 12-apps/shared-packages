/**
 * `@12-apps/pdf` — PDF documents for any app, on pdf-lib.
 *
 * Start with {@link createPdf}; everything is drawn through the
 * {@link PdfDocument} it returns, in points from the page's top-left corner,
 * and {@link PdfDocument.toBytes} gives the file. The package holds layout
 * primitives only: every word on the page comes from the caller.
 */
export { createPdf, PdfDocument } from "./document";
export type { FontFiles } from "./fonts";
export type { TableColumn, TableOptions } from "./table";
export type {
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
export { mm, PAGE_SIZES, type HexColor, type Margins, type PageSize, type PageSizeName } from "./units";
