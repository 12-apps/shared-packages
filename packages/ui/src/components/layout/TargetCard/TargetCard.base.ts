import type * as React from 'react';

import type { BoxBaseProps, BoxOffset } from '../Box/Box.base';
import type { BoxPropsWithoutHostRoles } from '../Box/Box.host-roles';

/**
 * THE CONTRACT BOTH `TargetCard` RENDERERS HONOUR.
 *
 * No MUI and no react-native here: this file ships in both declaration outputs.
 */
/**
 * A card lays its content out in flex and draws its own focus ring and states:
 * the grid, the container and its overrides, the ring, the cursor, a
 * height cap, Android's elevation, a soft ground, the `on-sunken` edge, a
 * shadow, `bgFade` and `transition` are a `Box`'s, not a card's.
 */
type TargetCardLayoutProps = Omit<
  BoxPropsWithoutHostRoles,
  'children' | 'scroll' | 'columns' | 'rows' | 'autoRows' | 'container' | 'below' | 'focusRing' | 'position' | 'maxHeight' | 'inert' | 'focusable' | 'cursor' | 'androidElevation' | 'controlsScrollMargin'
>;

export type TargetCardHeadingLevel = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

export interface TargetCardBaseProps extends TargetCardLayoutProps {
  /** The heading's words: the button's name, and the card's on a device. */
  heading: string;
  /** The heading's rank on the web; `h2` by default. A device's card is one button and has no rank. */
  headingLevel?: TargetCardHeadingLevel;
  /** What the press does, wherever on the card it lands. */
  onClick: () => void;
  /** `Box`'s, without the CSS expression: only a sticky box reads one. */
  top?: BoxOffset;
  /** Spacing units, without `Box`'s CSS expression. */
  pr?: number;
  /** A decorative mark above the heading, out of the screen reader's reach. */
  icon?: React.ReactNode;
  /** Text under the heading (a line, a status, a count): nothing interactive. */
  children?: React.ReactNode;
}

/**
 * The card's layout: a bordered paper column, each part replaced by the
 * caller's own prop. A prop passed as `undefined` keeps the card's value. The
 * corner (`TARGET_CARD_METRICS`) is each renderer's, in its own radius units,
 * and a `radius` prop replaces it.
 */
export function targetCardLayout(layout: BoxBaseProps): BoxBaseProps {
  const own = Object.fromEntries(Object.entries(layout).filter(([, value]) => value !== undefined));
  // In the units the box props take (spacing units for `p` and `gap`), as `sx` reads them.
  const defaultsSx: BoxBaseProps = {
    bordered: true,
    borderColor: 'divider',
    bg: 'paper',
    p: 2,
    direction: 'column',
    gap: 0.75,
    minWidth: 0,
  };
  return { ...defaultsSx, ...own };
}
