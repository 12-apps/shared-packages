'use client';

/**
 * A chip whose caveat is REACHABLE, not merely hoverable (FUT-495).
 *
 * The FUT-491 out-of-area badge rode a native `title` on a wrapper span: never
 * announced by assistive tech, and invisible on touch (no hover) — so the one
 * caveat that justifies showing an undeliverable price was missing for exactly
 * the users who most need it spelled out. The review flagged it; this is the
 * shape both caveats now share (out-of-area, and a failed source's reason):
 *
 * - a real tooltip — hover, keyboard focus, touch long-press — for the visible
 *   affordance, on a focusable wrapper so it is reachable without a mouse;
 * - the full text in the DOM, visually hidden, so every screen reader
 *   announces it WITH the chip instead of only while a tooltip happens to be
 *   open. That is also what makes the caveat assertable in a test without
 *   simulating hover. A device needs no such text: there the tooltip's trigger
 *   carries the explanation as its own hint, and both would be read.
 */
import type { JSX } from 'react';

import { Chip } from '@12-apps/ui/data-display/Chip';
import { Tooltip } from '@12-apps/ui/data-display/Tooltip';
import { Box } from '@12-apps/ui/layout/Box';
import type { ColorValue } from '@12-apps/ui/tokens';
import { VisuallyHidden } from '@12-apps/ui/utility/VisuallyHidden';

import { CAVEAT_WRAPPED } from './platform';

interface CaveatChipProps {
  /** The compact visible label — what fits beside a supplier or a source name. */
  label: string;
  /** The full explanation: tooltip text AND the announced description. */
  hint: string;
  color?: Extract<ColorValue, 'warning' | 'danger'>;
  /** Test id of what opens the explanation — the hook every surface's test asserts on. */
  dataTestId: string;
}

export function CaveatChip({
  label,
  hint,
  color = 'warning',
  dataTestId,
}: CaveatChipProps): JSX.Element {
  if (!CAVEAT_WRAPPED) {
    return (
      <Tooltip title={hint} describeChild maxWidth={340}>
        <Chip label={label} size="sm" variant="outlined" color={color} dataTestId={dataTestId} />
      </Tooltip>
    );
  }
  return (
    // `describeChild`: the chip keeps its own label and GAINS the explanation,
    // rather than having it replace the label for screen readers.
    <Tooltip title={hint} describeChild maxWidth={340}>
      <Box flow="inline" align="center" cursor="help" tabIndex={0} dataTestId={dataTestId}>
        <Chip label={label} size="sm" variant="outlined" color={color} />
        <VisuallyHidden>{hint}</VisuallyHidden>
      </Box>
    </Tooltip>
  );
}
