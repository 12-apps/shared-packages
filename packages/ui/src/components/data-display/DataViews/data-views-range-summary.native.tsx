/**
 * The applied window in words, and "Limpar", under a NUMBER range's boxes, on
 * the native renderer (the web's is `data-views-range-summary.tsx`).
 *
 * An inverted window simply matches nothing, and saying so beats an empty list
 * with no explanation (FUT-668). A DAY range says these on its calendar's hint
 * line instead (FUT-4144), so this renders nothing for one.
 */
import * as React from 'react';

import { useDataViewsCopy } from './data-views-copy-context';
import { isRangeSet, rangeChipLabel } from './data-views-range-values';
import type { RangeFieldConfig, RangeValue } from './data-views-types';
import type { InlineLevel } from '../../../platform/inline-level';
import { useBreakpointDown } from '../../../provider/use-breakpoint.native';
import { Button } from '../../form/Button/index.native';
import { Box } from '../../layout/Box/Box.native';
import { Text } from '../../typography/Text/Text.native';

/** Props of {@link RangeSummary}: the web's. */
export interface RangeSummaryProps<T extends Record<string, unknown>> {
  field: RangeFieldConfig<T>;
  value: RangeValue;
  onClear: () => void;
  testId: string;
}

export function RangeSummary<T extends Record<string, unknown>>({
  field,
  value,
  onClear,
  testId,
}: RangeSummaryProps<T>): React.JSX.Element | null {
  const copy = useDataViewsCopy();
  const phone = useBreakpointDown('sm');
  if (field.kind === 'day' || !isRangeSet(value)) return null;
  return (
    <Box direction="row" align="center" justify="between" gap={2} mt={phone ? 0.5 : 1.5}>
      <Text size={12} color="secondary" testID={`${testId}-summary`}>
        {rangeChipLabel(field, value)}
      </Text>
      <Button variant="text" size="sm" onPress={onClear} testID={`${testId}-clear`}>
        {copy.filters.clear}
      </Button>
    </Box>
  );
}
(RangeSummary as InlineLevel).inlineLevel = false;
