import Box from '@mui/material/Box/index.js';
import { keyframes, type SxProps, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { VISUALLY_HIDDEN_SX } from '../../../platform/visually-hidden';
import { sxRem } from '../../../tokens/relative';
import { PULL_REFRESH_Z_INDEX, type PullRefreshIndicatorBaseProps } from './PullRefresh.base';
import { PULL_REFRESH, PULL_REFRESH_GLYPH } from './PullRefresh.metrics';

/** The web `PullRefreshIndicator`: the shared contract, nothing more. */
export type PullRefreshIndicatorProps = PullRefreshIndicatorBaseProps;

const LESS_MOTION = '@media (prefers-reduced-motion: reduce)';

const spin = keyframes`from { rotate: 0deg } to { rotate: 360deg }`;

const chipSx = (offsetTop: number | string, zIndex: number | string): SxProps<Theme> => ({
  position: 'fixed',
  top: offsetTop,
  left: '50%',
  zIndex,
  width: sxRem(PULL_REFRESH.chip),
  height: sxRem(PULL_REFRESH.chip),
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: '50%',
  bgcolor: 'background.paper',
  color: 'text.secondary',
  boxShadow: PULL_REFRESH.elevation,
  // It slides under the thumb: one that took the touch would freeze the pull.
  pointerEvents: 'none',
  // Up by its own height, so at rest it is wholly above `top`.
  transform: 'translate(-50%, calc(var(--pwa-ptr-y, 0px) - 100%))',
  opacity: 'var(--pwa-ptr-opacity, 0)',
  '&:not([data-dragging="true"])': {
    transition: `transform ${PULL_REFRESH.settleMs}ms ease-out, opacity ${PULL_REFRESH.settleMs}ms ease-out`,
    [LESS_MOTION]: { transition: 'none' },
  },
  // The distance is in px and the chip grows with the reader's text: at rest it
  // is never less than its own height under `top`, or a large text cuts it.
  '&[data-phase="refreshing"]': {
    transform: 'translate(-50%, max(0px, calc(var(--pwa-ptr-y, 0px) - 100%)))',
  },
  '&[data-phase="armed"]': { color: 'primary.main' },
});

const glyphSx: SxProps<Theme> = {
  display: 'block',
  width: sxRem(PULL_REFRESH.glyph),
  height: sxRem(PULL_REFRESH.glyph),
  transition: `transform ${PULL_REFRESH.turnMs}ms ease-out`,
  // Upside down exactly as the pull arms.
  transform: 'rotate(calc(var(--pwa-ptr-progress, 0) * 180deg))',
  [LESS_MOTION]: { transition: 'none' },
  '[data-phase="refreshing"] &': {
    transform: 'none',
    animation: `${spin} ${PULL_REFRESH.spinMs}ms linear infinite`,
    [LESS_MOTION]: { animation: 'none' },
  },
};

/** `false` in the first commit: a live region that arrives with its words in it is not read out. */
function useMounted(): boolean {
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  return mounted;
}

/**
 * The chip of a pull to refresh, alone. How far it is out is not a prop: it is
 * read from `--pwa-ptr-y`, `--pwa-ptr-opacity` and `--pwa-ptr-progress`, written
 * on the node by whoever follows the finger.
 */
export const PullRefreshIndicator = React.forwardRef<HTMLDivElement, PullRefreshIndicatorProps>(
  ({ phase, status, offsetTop = 0, zIndex = PULL_REFRESH_Z_INDEX, dataTestId }, ref) => {
    const mounted = useMounted();
    return (
      <Box ref={ref} data-testid={dataTestId} data-phase={phase} sx={chipSx(offsetTop, zIndex)}>
        <Box component="svg" viewBox="0 0 24 24" aria-hidden sx={glyphSx}>
          <path
            d={phase === 'refreshing' ? PULL_REFRESH_GLYPH.arc : PULL_REFRESH_GLYPH.arrow}
            fill="none"
            stroke="currentColor"
            strokeWidth={PULL_REFRESH.stroke}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Box>
        {/* The region has no label, which would be read in place of its words, and
            the chip at rest is never hidden: the region must exist before it speaks. */}
        <Box component="span" role="status" aria-live="polite" sx={VISUALLY_HIDDEN_SX}>
          {mounted ? status : ''}
        </Box>
      </Box>
    );
  },
);

PullRefreshIndicator.displayName = 'PullRefreshIndicator';
