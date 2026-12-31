import { styled } from '@mui/material/styles/index.js';
import * as React from 'react';

import type { CollapsibleChevronProps } from './Collapsible.base';
import { COLLAPSIBLE_CHEVRON_MS } from './Collapsible.metrics';
import { GlyphIcon } from '../../../icons/GlyphIcon';
import ExpandMore from '../../../icons/glyphs/ExpandMore';

const Turning = styled(GlyphIcon, { shouldForwardProp: (prop) => prop !== 'open' })<{ open: boolean }>(({ open }) => ({
  transform: open ? 'rotate(180deg)' : 'none',
  transition: `transform ${COLLAPSIBLE_CHEVRON_MS}ms`,
  '@media (prefers-reduced-motion: reduce)': { transition: 'none' },
}));

/**
 * The chevron of a toggle the caller draws: it points down, and turns to point
 * up while `open`. It is a drawing alone, hidden from a screen reader, which
 * reads the state from the toggle's own `aria-expanded`.
 */
export const CollapsibleChevron = ({ size = 'sm', color = 'neutral', ...rest }: CollapsibleChevronProps): React.JSX.Element => (
  <Turning {...rest} glyph={ExpandMore} size={size} color={color} />
);
