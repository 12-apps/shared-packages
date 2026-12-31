import type { TextStyle, ViewStyle } from 'react-native';

import type { BreadcrumbsProps } from './Breadcrumbs.types.native';
import {
  ACTIVE_CRUMB,
  BAR_GLASS,
  BAR_PADDING_X,
  BAR_RADIUS,
  BAR_SHADOWS,
  barPaddingY,
  CRUMB_BOX,
  CRUMB_FOCUS,
  CRUMB_GLASS,
  CRUMB_PRESSED_ALPHA,
  crumbFontSize,
  LIST_GAP_NARROW,
} from './Breadcrumbs.metrics';
import { alpha } from '../../../tokens/color';
import { GLASS_SLATE } from '../../../tokens/ink.core';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { BLACK, WHITE } from '../../../tokens/shadow';
import type { UiTheme } from '../../../tokens/theme';
import { heldOnFill } from '../../../tokens/words-on-fill';

export { tapReach } from '../../../platform/tap-reach';

type Variant = NonNullable<BreadcrumbsProps['variant']>;
type Size = NonNullable<BreadcrumbsProps['size']>;
type Elevation = NonNullable<BreadcrumbsProps['elevation']>;

/** What every part of one trail is drawn with. */
export interface CrumbLook {
  readonly theme: UiTheme;
  readonly size: Size;
  readonly variant: Variant;
  /** Below the `sm` breakpoint: smaller text, tighter crumbs, a trail that wraps. */
  readonly narrow: boolean;
  /** The current crumb's ink where the trail's place gives it one; absent, the primary. */
  readonly currentInk?: string;
}

function glassShadow(dark: boolean, elevation: number): string {
  const { offsetPerStep, blurPerStep, shadow, highlight } = BAR_GLASS;
  const ink = alpha(BLACK, dark ? shadow.dark : shadow.light);
  const sheen = alpha(WHITE, dark ? highlight.dark : highlight.light);
  return `0px ${elevation * offsetPerStep}px ${elevation * blurPerStep}px ${ink}, inset 0px 1px 0px ${sheen}`;
}

function variantStyle({ theme, variant }: CrumbLook, elevation: Elevation): ViewStyle {
  const dark = theme.palette.mode === 'dark';
  switch (variant) {
    case 'glass':
      return {
        backgroundColor: alpha(dark ? GLASS_SLATE : WHITE, BAR_GLASS.alpha),
        borderWidth: 1,
        borderColor: alpha(dark ? WHITE : BLACK, BAR_GLASS.borderAlpha),
        boxShadow: glassShadow(dark, elevation),
      };
    case 'elevated':
      return { backgroundColor: theme.palette.background.paper, boxShadow: BAR_SHADOWS[elevation] };
    case 'outlined':
      return { borderWidth: 1, borderColor: theme.palette.divider };
    default:
      return {};
  }
}

export function barStyle(look: CrumbLook, elevation: Elevation): ViewStyle {
  const { theme, size, variant } = look;
  return {
    paddingVertical: theme.spacing(barPaddingY(size)),
    paddingHorizontal: theme.spacing(BAR_PADDING_X),
    borderRadius: theme.spacing(BAR_RADIUS[variant]),
    ...variantStyle(look, elevation),
  };
}

export function listStyle({ theme, narrow }: CrumbLook): ViewStyle {
  return {
    flexDirection: 'row',
    alignItems: 'center',
    ...(narrow ? { flexWrap: 'wrap', gap: theme.spacing(LIST_GAP_NARROW) } : {}),
  };
}

export const crumbInk = ({ theme, variant, currentInk }: CrumbLook, active: boolean): string => {
  const ink = active ? (currentInk ?? theme.palette.primary.main) : theme.palette.text.secondary;
  // These two bars paint a ground of their own; the others leave the words on what lies around.
  return variant === 'glass' || variant === 'elevated' ? ink : heldOnFill(theme, ink);
};

export function crumbTextStyle(look: CrumbLook, active: boolean): TextStyle {
  const { theme, size, narrow } = look;
  return {
    ...muiTypeStyle(theme, 'body1', crumbFontSize(size, narrow)),
    ...(active ? { fontWeight: `${ACTIVE_CRUMB.weight}` } : {}),
    color: crumbInk(look, active),
    flexShrink: 1,
  };
}

export function crumbBoxStyle({ theme, narrow }: CrumbLook): ViewStyle {
  const { x, y } = narrow ? CRUMB_BOX.narrow : CRUMB_BOX.wide;
  return {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing(CRUMB_BOX.gap),
    paddingVertical: theme.spacing(y),
    paddingHorizontal: theme.spacing(x),
    borderRadius: theme.spacing(CRUMB_BOX.radius),
    flexShrink: 1,
    minWidth: 0,
  };
}

/** The current crumb on glass: one flat wash halfway along the web's gradient. */
export function activeGlassStyle({ theme, variant }: CrumbLook): ViewStyle {
  if (variant !== 'glass') return {};
  const { main } = theme.palette.primary;
  return {
    backgroundColor: alpha(main, (CRUMB_GLASS.from + CRUMB_GLASS.to) / 2),
    borderWidth: 1,
    borderColor: alpha(main, CRUMB_GLASS.border),
  };
}

export function pressStateStyle({ theme }: CrumbLook, state: { pressed: boolean; focused: boolean }): ViewStyle {
  const { main } = theme.palette.primary;
  return {
    ...(state.focused
      ? {
          backgroundColor: alpha(main, CRUMB_FOCUS.washAlpha),
          outlineWidth: CRUMB_FOCUS.width,
          outlineStyle: 'solid',
          outlineColor: main,
          outlineOffset: CRUMB_FOCUS.offset,
        }
      : { outlineWidth: 0 }),
    ...(state.pressed ? { backgroundColor: alpha(main, CRUMB_PRESSED_ALPHA) } : {}),
  };
}

/** A crumb's height: its line of text and the padding round it. */
export function crumbHeight({ theme, size, narrow }: CrumbLook): number {
  const { lineHeight } = muiTypeStyle(theme, 'body1', crumbFontSize(size, narrow));
  return lineHeight + 2 * theme.spacing((narrow ? CRUMB_BOX.narrow : CRUMB_BOX.wide).y);
}
