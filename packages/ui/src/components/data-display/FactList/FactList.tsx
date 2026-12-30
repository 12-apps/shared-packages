import Box from '@mui/material/Box/index.js';
import React from 'react';

import { FACT_LIST_STACK_BELOW } from './FactList.base';
import { FACT_LIST_COLUMN_GAP, FACT_LIST_ROW_GAP, FACT_LIST_STACKED_GAP } from './FactList.metrics';
import type { FactListProps } from './FactList.types';
import { resolveTestId } from '../../../platform/test-id';
import { rem } from '../../../tokens/relative';
import { Text } from '../../typography/Text';
import { ownWords } from '../../../platform/words-around';

/** A container name per list, so a nested list answers to its own box. */
function containerName(id: string): string {
  return `fact-list-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

/**
 * Label–value pairs (`<dl>`): the labels one column as wide as the widest of
 * them, the values a second, both centred on their row; below `stackBelow`
 * px of the list's own width (a container query) every value sits under its
 * label.
 */
export const FactList: React.FC<FactListProps> = ({ facts, stackBelow = FACT_LIST_STACK_BELOW, ...testIdProps }) => {
  const name = containerName(React.useId());
  return ownWords(
    <Box sx={{ containerType: 'inline-size', containerName: name }} data-testid={resolveTestId(testIdProps)}>
      <Box
        component="dl"
        sx={(theme) => ({
          m: 0,
          display: 'grid',
          gridTemplateColumns: 'max-content minmax(0, 1fr)',
          columnGap: FACT_LIST_COLUMN_GAP,
          rowGap: FACT_LIST_ROW_GAP,
          alignItems: 'center',
          [`@container ${name} (max-width: ${rem(theme, stackBelow - 0.02)})`]: {
            gridTemplateColumns: 'minmax(0, 1fr)',
            rowGap: FACT_LIST_STACKED_GAP,
            '& dd': { mb: FACT_LIST_ROW_GAP - FACT_LIST_STACKED_GAP },
            '& dd:last-of-type': { mb: 0 },
          },
        })}
      >
        {facts.map((fact) => (
          <React.Fragment key={fact.key}>
            <Box component="dt" sx={{ m: 0 }}>
              <Text variant="body" size="sm" color="secondary" as="span">
                {fact.label}
              </Text>
            </Box>
            <Box component="dd" sx={{ m: 0, minWidth: 0 }} data-testid={fact.dataTestId}>
              {typeof fact.value === 'string' ? (
                <Text variant="body" as="span">
                  {fact.value}
                </Text>
              ) : (
                fact.value
              )}
            </Box>
          </React.Fragment>
        ))}
      </Box>
    </Box>
  );
};
