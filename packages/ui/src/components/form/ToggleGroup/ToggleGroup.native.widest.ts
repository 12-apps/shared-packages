import * as React from 'react';

import type { ToggleOption } from './ToggleGroup.base';

/**
 * The width a `framed` control that hugs its parts holds every label at: the
 * widest of the options drawn, a point over so a rounded-down measure cuts
 * nothing. A width of 0 is a label not laid out (hidden), never a measure: the
 * last good one stays.
 */
export function useWidestLabel(options: readonly ToggleOption[]): {
  widest: number;
  report: (value: string, width: number) => void;
} {
  const [widths, setWidths] = React.useState<Readonly<Record<string, number>>>({});
  const report = React.useCallback((value: string, width: number) => {
    if (width > 0) setWidths((known) => (known[value] === width ? known : { ...known, [value]: width }));
  }, []);
  const measured = options.flatMap((option) => widths[option.value] ?? []);
  return { widest: measured.length > 0 ? Math.ceil(Math.max(...measured)) + 1 : 0, report };
}
