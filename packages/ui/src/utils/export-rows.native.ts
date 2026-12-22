/**
 * `exportRows` on React Native: the same file the web downloads, handed to the
 * system share sheet, where the person saves it to Files, mails it or sends it
 * to a chat. A phone has no download folder to drop it in.
 *
 * The bytes are `./export-rows.core`'s, so a CSV shared from the app is the CSV
 * the admin downloads.
 */
import { Share } from 'react-native';

import { type ExportColumn, type ExportFormat, exportFile } from './export-rows.core';

export type { ExportColumn } from './export-rows.core';

/**
 * Serialise `rows` using `columns` and open the share sheet with them, titled
 * `<baseName>.<ext>`.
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
  // Fire and forget, as the web download is: a sheet the person closes
  // resolves as dismissed. A platform that refuses to open one is an
  // unexpected failure, so it is not caught here: the rejection reaches the
  // host's unhandled-rejection handler (its Sentry). This package cannot
  // import `@12-apps/observability-frontend/report`, which depends on it.
  void Share.share(
    { title: file.filename, message: file.content },
    { subject: file.filename, dialogTitle: file.filename },
  );
}
