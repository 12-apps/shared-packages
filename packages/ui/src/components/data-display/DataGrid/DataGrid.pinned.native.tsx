/**
 * The pinned row's two signals on native, as on the web (`DataGrid.pinned.tsx`,
 * FUT-4745): a primary ACCENT bar on the row's leading edge, and a FAINT
 * primary fill in light mode only (dark mode carries none, so `error` text
 * keeps its contrast). The host's label is read aloud and never seen.
 */
import type React from 'react';

import type { UiTheme } from '../../../tokens/theme';
import type { BoxTint } from '../../layout/Box/Box.base';
import { Box } from '../../layout/Box/Box.native';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';

import { GRID_PINNED_ACCENT_WIDTH, PINNED_FILL_OPACITY } from './DataGrid.metrics';

/** The pinned row's fill: a faint primary wash in light mode, none in dark. */
export const pinnedRowWash = (theme: UiTheme): BoxTint | undefined =>
  theme.palette.mode === 'dark' ? undefined : { color: 'primary', alpha: PINNED_FILL_OPACITY };

/** The leading accent bar, over the row's edge so it takes no width and nothing beside it moves. */
export const PinnedAccent: React.FC<{ theme: UiTheme; testID: string }> = ({ theme, testID }) => (
  <Box
    testID={testID}
    position="absolute"
    top={0}
    bottom={0}
    left={0}
    width={GRID_PINNED_ACCENT_WIDTH * theme.density.factor}
    bg="primary"
    pointerEvents="none"
  />
);

/** The host's words for the pinned row, out of sight; nothing without a label. */
export const PinnedLabel: React.FC<{ label?: string; testID: string }> = ({ label, testID }) =>
  label ? <VisuallyHidden testID={testID}>{label}</VisuallyHidden> : null;
