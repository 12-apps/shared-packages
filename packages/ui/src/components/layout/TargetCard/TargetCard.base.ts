import type * as React from 'react';

import type { UiTheme } from '../../../tokens/theme';
import type { BoxBaseProps } from '../Box/Box.base';

/**
 * THE CONTRACT BOTH `TargetCard` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */
/**
 * A card lays its content out in flex and draws its own focus ring and states:
 * the grid, the container and its overrides, the ring and the cursor are a
 * `Box`'s, not a card's.
 */
type TargetCardLayoutProps = Omit<
  BoxBaseProps,
  'children' | 'scroll' | 'columns' | 'rows' | 'autoRows' | 'container' | 'below' | 'focusRing' | 'position' | 'inert' | 'focusable' | 'cursor'
>;

export type TargetCardHeadingLevel = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

export interface TargetCardBaseProps extends TargetCardLayoutProps {
  /** The heading's words: the button's name, and the card's on a device. */
  heading: string;
  /** The heading's rank on the web; `h2` by default. A device's card is one button and has no rank. */
  headingLevel?: TargetCardHeadingLevel;
  /** What the press does, wherever on the card it lands. */
  onClick: () => void;
  /** A decorative mark above the heading, out of the screen reader's reach. */
  icon?: React.ReactNode;
  /** Text under the heading (a line, a status, a count): nothing interactive. */
  children?: React.ReactNode;
}

/** The corner, as a multiple of the theme's base radius (`shape.borderRadius`). */
const RADIUS_FACTOR = 3;

/**
 * The card's layout: a bordered paper column, each part replaced by the
 * caller's own prop. A prop passed as `undefined` keeps the card's value.
 */
export function targetCardLayout(layout: BoxBaseProps, theme: UiTheme): BoxBaseProps {
  const own = Object.fromEntries(Object.entries(layout).filter(([, value]) => value !== undefined));
  return {
    bordered: true,
    borderColor: 'divider',
    bg: 'paper',
    radius: theme.radius.md * RADIUS_FACTOR,
    p: 2,
    direction: 'column',
    gap: 0.75,
    minWidth: 0,
    ...own,
  };
}
