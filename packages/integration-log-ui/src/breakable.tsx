import { BreakAfter } from '@12-apps/ui/typography/BreakAfter';
import type { JSX } from 'react';

/**
 * An id as one readable run that may break after each `.` (`charge.` /
 * `create`), so a narrow column wraps an operation name between its parts
 * rather than mid-word. A part still too long for the line breaks where the
 * `Text` around it lets it (`wrapAnywhere`).
 */
export function Breakable({ text }: { text: string }): JSX.Element {
  return <BreakAfter text={text} after="." />;
}
