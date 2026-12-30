/**
 * What the screen may put around the table in its own words: a picture and a
 * sentence above it, a note under the actions. The package words and draws none of them.
 */
import type { JSX, ReactNode } from 'react';

import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';

/** The picture and the sentence above the table, when the screen gave either. */
export function CompareIntro({
  subtitle,
  illustration,
  gap,
}: {
  subtitle: string | undefined;
  illustration: ReactNode;
  gap: number;
}): JSX.Element | null {
  const hasText = subtitle !== undefined && subtitle !== '';
  const hasPicture = illustration !== undefined && illustration !== null && illustration !== false;
  if (!hasText && !hasPicture) return null;
  return (
    <Box direction="row" align="center" columnGap={2} mb={gap} dataTestId="plan-compare-intro">
      {hasPicture ? (
        <Box shrink={0} dataTestId="plan-compare-illustration">
          {illustration}
        </Box>
      ) : null}
      {hasText ? (
        // The words wrap in the room the picture leaves; a device's row does not shrink them unasked.
        <Box shrink={1} minWidth={0}>
          <Text align="start" color="secondary" dataTestId="plan-compare-subtitle">
            {subtitle}
          </Text>
        </Box>
      ) : null}
    </Box>
  );
}

/** The note under the table, when the screen gave one. */
export function CompareFootnote({
  footnote,
}: {
  footnote: string | undefined;
}): JSX.Element | null {
  if (footnote === undefined || footnote === '') return null;
  return (
    <Box mt={1}>
      <Text align="start" size="sm" color="secondary" dataTestId="plan-compare-footnote">
        {footnote}
      </Text>
    </Box>
  );
}
