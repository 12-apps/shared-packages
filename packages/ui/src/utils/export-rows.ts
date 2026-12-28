/**
 * Serialise rows and hand the browser a download.
 *
 * The companion of the grid's Export control, which emits a REQUEST and leaves
 * the producing to the host — this is the producing half, for the common case
 * where the host already has the rows and only needs a file out of them.
 *
 * The serialising is `./export-rows.core` (shared with the native build, which
 * hands the same file to the share sheet); this file is the browser download.
 */
import { type ExportColumn, type ExportFormat, exportFile } from './export-rows.core';

export type { ExportColumn } from './export-rows.core';

function triggerDownload(content: string, filename: string, mimeType: string): void {
  // A no-op without a document, so a module that imports this can still be
  // loaded by a test runner or a server render without guarding the import.
  if (typeof window === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/**
 * Serialise `rows` using `columns` and download them as `<baseName>.<ext>`.
 *
 * @param format - `csv` (also what the Excel option produces) or `json`.
 * @param baseName - File name without extension; the consumer's word for the
 *   collection, so it is never derived from a type name here.
 */
export function exportRows<T>(
  format: ExportFormat,
  rows: readonly T[],
  columns: readonly ExportColumn<T>[],
  baseName: string,
): void {
  const file = exportFile(format, rows, columns, baseName);
  triggerDownload(file.content, file.filename, file.mimeType);
}
