/**
 * The serialising half of `exportRows`, with no renderer behind it: the web
 * file hands the result to a download and the native one to the share sheet,
 * so both write the same bytes for the same rows.
 *
 * Dependency-free on purpose: "Excel" is emitted as CSV, which Excel opens
 * natively. A spreadsheet library would add ~700KB to a bundle for column
 * widths nobody asked for, and the one thing a real `.xlsx` buys — types that
 * survive the round trip — is not something a CSV export of an admin list is
 * being asked for.
 */

/** The file kinds `exportRows` writes: `csv` (also what the Excel option produces) or `json`. */
export type ExportFormat = 'csv' | 'json';

/** One column of the exported file: its header, and how to read a row. */
export interface ExportColumn<T> {
  /** Column header, used as the CSV column and the JSON key. */
  header: string;
  /** Extract the cell value for a row. */
  value: (row: T) => string | number | boolean | null | undefined;
}

/** What one export produces: the text, the file name with its extension, and its MIME type. */
export interface ExportFile {
  content: string;
  filename: string;
  mimeType: string;
}

function escapeCsvCell(value: string): string {
  // Quote when the cell contains a comma, a quote or a newline; double any
  // embedded quote. Without this a name with a comma silently shifts every
  // column after it by one, which reads as corrupt data rather than as a bug.
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function toCsv<T>(rows: readonly T[], columns: readonly ExportColumn<T>[]): string {
  const head = columns.map((column) => escapeCsvCell(column.header)).join(',');
  const body = rows
    .map((row) =>
      columns
        .map((column) => {
          const cell = column.value(row);
          return escapeCsvCell(cell == null ? '' : String(cell));
        })
        .join(','),
    )
    .join('\n');
  return `${head}\n${body}`;
}

function toJson<T>(rows: readonly T[], columns: readonly ExportColumn<T>[]): string {
  const records = rows.map((row) => {
    const record: Record<string, string | number | boolean | null> = {};
    for (const column of columns) {
      const cell = column.value(row);
      record[column.header] = cell == null ? null : (cell as string | number | boolean);
    }
    return record;
  });
  return JSON.stringify(records, null, 2);
}

/**
 * Serialise `rows` using `columns` into the file `exportRows` hands on.
 *
 * @param baseName - File name without extension; the consumer's word for the
 *   collection, so it is never derived from a type name here.
 */
export function exportFile<T>(
  format: ExportFormat,
  rows: readonly T[],
  columns: readonly ExportColumn<T>[],
  baseName: string,
): ExportFile {
  if (format === 'json') {
    return { content: toJson(rows, columns), filename: `${baseName}.json`, mimeType: 'application/json' };
  }
  return { content: toCsv(rows, columns), filename: `${baseName}.csv`, mimeType: 'text/csv;charset=utf-8' };
}
