import type { PdfDocument } from "./document";
import type { HexColor } from "./units";

export interface TableColumn {
  /** The header text of the column. */
  header: string;
  /** Width in points; columns without one share what the others leave. */
  width?: number;
  align?: "left" | "center" | "right";
}

export interface TableOptions {
  columns: readonly TableColumn[];
  /** One string per column, per row. */
  rows: readonly (readonly string[])[];
  /** Font size of the cells and the header. Default 9. */
  size?: number;
  /** Space between a cell's text and its edges. Default 4 pt. */
  padding?: number;
  /** Background of the header row. */
  headerFill?: HexColor;
  headerColor?: HexColor;
  /** Colour of the rules under the header and between rows; omitted, no rules. */
  ruleColor?: HexColor;
  /** Background of every other body row. */
  stripeFill?: HexColor;
  color?: HexColor;
  /** Draw the header again at the top of every page the table continues on. Default true. */
  repeatHeader?: boolean;
}

interface Layout {
  x: number;
  widths: number[];
  size: number;
  padding: number;
  step: number;
}

function columnWidths(doc: PdfDocument, columns: readonly TableColumn[]): number[] {
  const fixed = columns.reduce((sum, column) => sum + (column.width ?? 0), 0);
  const open = columns.filter((column) => column.width === undefined).length;
  const share = open === 0 ? 0 : Math.max(0, doc.contentWidth - fixed) / open;
  return columns.map((column) => column.width ?? share);
}

/** Every cell of a row wrapped to its column; the row is as tall as its tallest cell. */
function wrapRow(doc: PdfDocument, cells: readonly string[], layout: Layout, bold: boolean): string[][] {
  return layout.widths.map((width, index) =>
    doc.wrap(cells[index] ?? "", Math.max(1, width - layout.padding * 2), { size: layout.size, bold }),
  );
}

function rowHeight(lines: string[][], layout: Layout): number {
  const most = Math.max(1, ...lines.map((cell) => cell.length));
  return most * layout.step + layout.padding * 2;
}

interface RowPaint {
  fill?: HexColor;
  color?: HexColor;
  bold: boolean;
  ruleColor?: HexColor;
}

function paintRow(doc: PdfDocument, lines: string[][], columns: readonly TableColumn[], layout: Layout, paint: RowPaint): void {
  const height = rowHeight(lines, layout);
  const top = doc.cursor;
  const total = layout.widths.reduce((sum, width) => sum + width, 0);
  if (paint.fill) doc.box({ x: layout.x, top, width: total, height }, { fill: paint.fill });
  let left = layout.x;
  lines.forEach((cell, index) => {
    const width = layout.widths[index] ?? 0;
    const style = { size: layout.size, bold: paint.bold, color: paint.color, align: columns[index]?.align };
    cell.forEach((line, row) => {
      const lineTop = top + layout.padding + row * layout.step;
      doc.drawLine(line, left + layout.padding, width - layout.padding * 2, lineTop, style);
    });
    left += width;
  });
  doc.cursor = top + height;
  if (paint.ruleColor) {
    doc.line({ x: layout.x, top: doc.cursor }, { x: layout.x + total, top: doc.cursor }, { color: paint.ruleColor });
  }
}

/**
 * A table flowing at the cursor. Cells wrap inside their column and a row is
 * never split: a row that does not fit goes to the next page, where the
 * header is drawn again first. A row taller than a whole page is drawn on a
 * page of its own and runs past the bottom margin.
 */
export function table(doc: PdfDocument, options: TableOptions): void {
  const size = options.size ?? 9;
  const layout: Layout = {
    x: doc.margins.left,
    widths: columnWidths(doc, options.columns),
    size,
    padding: options.padding ?? 4,
    step: doc.lineHeight({ size }),
  };
  const header = wrapRow(doc, options.columns.map((column) => column.header), layout, true);
  const headerPaint: RowPaint = {
    fill: options.headerFill,
    color: options.headerColor,
    bold: true,
    ruleColor: options.ruleColor,
  };
  const headerHeight = rowHeight(header, layout);
  const drawHeader = (): void => paintRow(doc, header, options.columns, layout, headerPaint);

  const first = options.rows[0] ? rowHeight(wrapRow(doc, options.rows[0], layout, false), layout) : 0;
  doc.ensure(headerHeight + first);
  drawHeader();
  options.rows.forEach((cells, index) => {
    const lines = wrapRow(doc, cells, layout, false);
    const height = rowHeight(lines, layout);
    if (height > doc.remaining) {
      doc.addPage();
      if (options.repeatHeader ?? true) drawHeader();
    }
    const fill = index % 2 === 1 ? options.stripeFill : undefined;
    paintRow(doc, lines, options.columns, layout, { fill, color: options.color, bold: false, ruleColor: options.ruleColor });
  });
}
