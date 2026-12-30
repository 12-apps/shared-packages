/**
 * The full matrix, behind a disclosure.
 *
 * This is where every line the cards no longer print actually lives. The shape
 * is the point: a label is stated ONCE, across a row, with one cell per tier —
 * where four cards stated the same thirty labels four times and made a
 * left-to-right comparison something the reader had to do from memory.
 *
 * Closed by default. Most visits to this screen are "what am I on" and "what
 * does the next one cost", and both are answered above; the matrix is for the
 * one visit in ten that is actually comparing, and it costs that visit a
 * single press.
 *
 * The matrix itself is `ComparisonMatrix`, shared with the per-screen
 * `PlanCompareDialog`; this module is only the disclosure around it. With large
 * text on a narrow screen the rows stack, as that dialog's do
 * (`fullMatrixLayoutFor`).
 */
import { useState, type JSX } from 'react';

import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { useMeasure } from '@12-apps/ui/layout/WidthQuery';

import type { ComparisonTier } from '../plan-wire';
import { ComparisonMatrix, NO_BADGES } from './comparison-matrix';
import { buildMatrix } from './comparison-rows';
import type { ComparisonTableCopy } from './copy';
import { fullMatrixLayoutFor, knownWidth, StackedFrame } from './plan-compare-layout';
import { StackedMatrix } from './stacked-matrix';
import { useTextScale } from './text-scale';

export function ComparisonTable({
  tiers,
  copy,
}: {
  tiers: ComparisonTier[];
  copy: ComparisonTableCopy;
}): JSX.Element | null {
  const [open, setOpen] = useState(false);
  const { measureProps, width } = useMeasure();
  const { scale, ruler } = useTextScale();
  if (tiers.length === 0) return null;
  const sections = buildMatrix(tiers);
  if (sections.length === 0) return null;

  const stacked = fullMatrixLayoutFor(knownWidth(width), scale) === 'stacked';

  return (
    <Box {...measureProps} position="relative">
      {ruler}
      {/* A row, so a device draws the button as wide as its words, and
          a box that shrinks, so large words wrap instead of being cut. */}
      <Box direction="row">
        <Box direction="column" shrink={1} minWidth={0}>
          <Button
            variant="text"
            size="sm"
            onClick={() => setOpen((was) => !was)}
            aria-expanded={open}
            wrapLabel
            data-testid="plan-compare-toggle"
          >
            {open ? copy.close : copy.open}
          </Button>
        </Box>
      </Box>
      {/* Unmounted rather than hidden while closed: ~30 rows × 5 columns is
          real DOM, and nothing below depends on it existing. */}
      {open && stacked ? (
        <Box mt={1} bg="paper" radius="lg">
          <StackedFrame label={copy.open}>
            {(visibleWidth) => (
              <StackedMatrix
                tiers={tiers}
                sections={sections}
                copy={copy}
                badges={NO_BADGES}
                sectionTitles
                visibleWidth={visibleWidth}
              />
            )}
          </StackedFrame>
        </Box>
      ) : null}
      {open && !stacked ? (
        <Box mt={1} bg="paper" bordered radius="lg" overflow="hidden">
          <ComparisonMatrix
            tiers={tiers}
            sections={sections}
            copy={copy}
            dataTestId="plan-comparison-table"
          />
        </Box>
      ) : null}
    </Box>
  );
}
