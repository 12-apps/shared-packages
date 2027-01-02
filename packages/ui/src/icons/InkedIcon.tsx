import { styled } from '@mui/material/styles/index.js';
import * as React from 'react';

import { iconFill } from './icon-color';
import type { InkedIconProps } from './InkedIcon.types';
import type { BoxPx } from '../components/layout/Box/box-px';
import { lengthCss } from '../components/layout/Box/box-px-css';
import { resolveTestId } from '../platform/test-id';
import { useUiTheme } from '../provider/use-ui-theme';

const Slot = styled('span', { shouldForwardProp: (prop) => prop !== 'held' })<{ held?: BoxPx }>(({ theme, held }) => ({
  display: 'inline-flex',
  flexShrink: 0,
  ...(held !== undefined && { '& svg': { width: lengthCss(theme, held), height: lengthCss(theme, held) } }),
}));

/**
 * The colour of an icon a component is HANDED as a node: a house colour for any
 * icon inside that states none, which it inherits. A component that draws the
 * icon itself writes `<Icon color>`.
 */
export function InkedIcon({ color, ink: step, size, disabled = false, children, ...ids }: InkedIconProps): React.JSX.Element {
  const theme = useUiTheme();
  const ink = disabled ? theme.palette.text.disabled : iconFill(theme, color, 'inherit', step);
  return (
    <Slot held={size} data-testid={resolveTestId(ids)} style={{ color: ink }}>
      {children}
    </Slot>
  );
}
