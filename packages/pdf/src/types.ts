import type { FontFiles } from "./fonts";
import type { HexColor, Margins, PageSize, PageSizeName } from "./units";

export interface PdfDocumentOptions {
  /** A named paper size or `[width, height]` in points. Default A4 portrait. */
  size?: PageSizeName | PageSize;
  /** One number for all four sides, or per side, in points. Default 15 mm. */
  margins?: number | Partial<Margins>;
  /** Fonts to set the text in instead of the bundled Noto Sans (TTF or OTF bytes). */
  fonts?: FontFiles;
  /** Document metadata. Nothing is written that is not given here. */
  title?: string;
  author?: string;
  subject?: string;
  /** The creation date to record; omitted, none is written, so the same input gives the same bytes. */
  creationDate?: Date;
}

export interface TextStyle {
  /** Font size in points. Default 10. */
  size?: number;
  bold?: boolean;
  color?: HexColor;
  align?: "left" | "center" | "right";
  /** Line height as a multiple of the size. Default 1.3. */
  lineHeight?: number;
}

export interface TextBlockOptions extends TextStyle {
  /** Left edge of the block; default the left margin. */
  x?: number;
  /** Width of the block; default the rest of the content width from `x`. */
  width?: number;
  /** Keep at most this many lines; the last one is cut with an ellipsis. */
  maxLines?: number;
}

export interface Point {
  x: number;
  top: number;
}

export interface LineOptions {
  color?: HexColor;
  /** Default 0.5 pt. */
  thickness?: number;
  /** Dash pattern in points, e.g. `[3, 2]`. */
  dash?: number[];
}

export interface BoxOptions {
  fill?: HexColor;
  stroke?: HexColor;
  /** Default 0.5 pt when there is a stroke. */
  strokeWidth?: number;
}

export interface ImageOptions {
  /** Placement; omitted, the image flows at the cursor from the left margin. */
  x?: number;
  top?: number;
  /** One side alone keeps the aspect ratio; neither fits the content width at most. */
  width?: number;
  height?: number;
}

export interface MatrixOptions {
  x?: number;
  top?: number;
  /** The side of the whole square, in points. */
  size: number;
  color?: HexColor;
  /** Blank modules kept around the code, the "quiet zone". Default 0. */
  quiet?: number;
}

export interface PageNumberOptions {
  /** The label for a page; default `"<page> / <total>"`. Pass your own words here. */
  format?: (page: number, total: number) => string;
  size?: number;
  color?: HexColor;
  align?: "left" | "center" | "right";
}
