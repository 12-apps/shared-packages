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
  crumbFontSize,
  LIST_GAP_NARROW,
} from './Breadcrumbs.metrics';
import { currentCrumb, glassBar, linkCrumb } from './Breadcrumbs.paint';
import { muiTypeStyle } from '../../../tokens/mui-type';
import type { UiTheme } from '../../../tokens/theme';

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

function variantStyle({ theme, variant }: CrumbLook, elevation: Elevation): ViewStyle {
  switch (variant) {
    case 'glass': {
      const { ground, line, shadow, light } = glassBar(theme);
      const { offsetPerStep, blurPerStep } = BAR_GLASS;
      return {
        backgroundColor: ground,
        borderWidth: 1,
        borderColor: line,
        boxShadow: `0px ${elevation * offsetPerStep}px ${elevation * blurPerStep}px ${shadow}, inset 0px 1px 0px ${light}`,
      };
    }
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

/** What a finger or the keyboard does to a crumb. */
export interface CrumbState {
  readonly pressed: boolean;
  readonly focused: boolean;
}

/** The word of a crumb: the current one's, or a link's in the state it is in. */
export const crumbInk = ({ theme, variant, currentInk }: CrumbLook, active: boolean, { pressed, focused }: Partial<CrumbState> = {}): string => {
  if (active) return currentCrumb(theme, variant, currentInk).ink;
  const link = linkCrumb(theme, variant);
  if (pressed) return link.pressed.quiet;
  return focused ? link.focus.ink : link.ink;
};

export function crumbTextStyle(look: CrumbLook, active: boolean, state?: CrumbState): TextStyle {
  const { theme, size, narrow } = look;
  return {
    ...muiTypeStyle(theme, 'body1', crumbFontSize(size, narrow)),
    ...(active ? { fontWeight: `${ACTIVE_CRUMB.weight}` } : {}),
    color: crumbInk(look, active, state),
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
  const { between, line } = currentCrumb(theme, variant);
  return { backgroundColor: between, borderWidth: 1, borderColor: line };
}

export function pressStateStyle({ theme, variant }: CrumbLook, state: CrumbState): ViewStyle {
  const { focus, pressed, ring } = linkCrumb(theme, variant);
  return {
    ...(state.focused
      ? {
          backgroundColor: focus.ground,
          outlineWidth: CRUMB_FOCUS.width,
          outlineStyle: 'solid',
          outlineColor: ring,
          outlineOffset: CRUMB_FOCUS.offset,
        }
      : { outlineWidth: 0 }),
    ...(state.pressed ? { backgroundColor: pressed.ground } : {}),
  };
}

/** A crumb's height: its line of text and the padding round it. */
export function crumbHeight({ theme, size, narrow }: CrumbLook): number {
  const { lineHeight } = muiTypeStyle(theme, 'body1', crumbFontSize(size, narrow));
  return lineHeight + 2 * theme.spacing((narrow ? CRUMB_BOX.narrow : CRUMB_BOX.wide).y);
}
