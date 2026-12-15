import MuiBox from '@mui/material/Box/index.js';
import { useTheme } from '@mui/material/styles/index.js';
import type { SxProps, Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { resolveBoxLayout, splitBoxProps, type BoxLayout } from './box-layout';
import type { BoxProps } from './Box.types';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme';
import { rem } from '../../../tokens/relative';
import { surfaces } from '../../../tokens/surfaces';

/**
 * `sx` is not CSS: it reads a bare number on `padding`, `margin` or `gap` as
 * SPACING UNITS, on `borderRadius` as a multiple of `shape.borderRadius`, and a
 * `width` of `1` or less as a fraction. The resolver's numbers are already px,
 * so every one of them is written as a length string — otherwise a `p={2}` box
 * renders 128px of padding on the web and 16dp on native, which is the one
 * thing this component exists to rule out.
 *
 * Spacing, radius and the border are already the host theme's own px (read
 * through `uiThemeFromMui`), so they stay px: through `rem` they would scale
 * twice. `width`/`height`, the size limits and the offsets are the caller's
 * design px, so they go through `rem`. `zIndex` and `aspectRatio` are bare
 * numbers in CSS too and pass through untouched.
 */
const PX_KEYS = new Set<keyof BoxLayout>([
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
  'gap', 'rowGap', 'columnGap', 'borderRadius', 'borderWidth',
  'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
]);
const DESIGN_PX_KEYS = new Set<keyof BoxLayout>([
  'width', 'height', 'minHeight', 'minWidth', 'maxWidth', 'flexBasis', 'top', 'right', 'bottom', 'left',
]);

function lengthOf(theme: Theme, key: keyof BoxLayout, value: number): string | number {
  if (DESIGN_PX_KEYS.has(key)) return rem(theme, value);
  return PX_KEYS.has(key) ? `${value}px` : value;
}

export function layoutToSx(layout: BoxLayout, theme: Theme): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(layout).map(([key, value]) => [
      key,
      typeof value === 'number' ? lengthOf(theme, key as keyof BoxLayout, value) : value,
    ]),
  );
}

/** `raised` and `sunken` read the host's named surfaces, which only the MUI theme carries; a `tint` still wins. */
function surfaceSx({ bg, tint }: Pick<BoxProps, 'bg' | 'tint'>, muiTheme: Theme): SxProps<Theme>[] {
  return tint === undefined && (bg === 'raised' || bg === 'sunken') ? [{ backgroundColor: surfaces(muiTheme)[bg] }] : [];
}

/** `scroll` is one element on the web: it scrolls itself, and only when its content overflows. */
const SCROLLS = { overflowY: 'auto' } as const;

/** `inert`'s look: the host theme's disabled opacity, and text that cannot be selected. */
const inertLook = (theme: Theme) => ({ opacity: theme.palette.action.disabledOpacity, userSelect: 'none' }) as const;

/**
 * The `inert` attribute as this React spells it: React 19 takes the boolean,
 * React 18 knows no `inert` and writes only a string (`''` is "present").
 */
const INERT_ATTRIBUTE: Record<string, unknown> =
  Number(React.version.split('.')[0]) >= 19 ? { inert: true } : { inert: '' };

/** The attributes an `inert` box carries: out of reach, and announced as disabled. */
export function inertAttributes(inert: boolean | undefined): Record<string, unknown> {
  return inert ? { ...INERT_ATTRIBUTE, 'aria-disabled': true } : {};
}

/** `focusable`: a place the focus is moved to, never a control, so no ring is drawn there. */
const FOCUS_TARGET = { '&:focus': { outline: 'none' } } as const;

/** The attribute a `focusable` box carries: focusable from code, never a Tab stop. */
function focusTargetAttributes(focusable: boolean | undefined): Record<string, unknown> {
  return focusable ? { tabIndex: -1 } : {};
}

/**
 * The web `Box`: MUI's, with the neutral layout props resolved into `sx` ahead
 * of whatever `sx` the caller adds — so the caller's escape hatch still wins.
 */
export const Box = React.forwardRef<HTMLDivElement, BoxProps>(
  ({ children, sx, ...props }, ref) => {
    const theme = useUiTheme();
    const muiTheme = useTheme();
    const { layout, rest } = splitBoxProps(props);
    const resolved = layoutToSx(resolveBoxLayout(layout, theme), muiTheme) as SxProps<Theme>;
    const testId = resolveTestId(layout);
    const merged: SxProps<Theme> = [
      resolved,
      ...surfaceSx(layout, muiTheme),
      ...(layout.scroll ? [SCROLLS] : []),
      ...(layout.inert ? [inertLook(muiTheme)] : []),
      ...(layout.focusable ? [FOCUS_TARGET] : []),
      ...(Array.isArray(sx) ? sx : sx === undefined ? [] : [sx]),
    ] as SxProps<Theme>;

    return (
      <MuiBox ref={ref} sx={merged} data-testid={testId} {...inertAttributes(layout.inert)} {...focusTargetAttributes(layout.focusable)} {...rest}>
        {children}
      </MuiBox>
    );
  },
);

Box.displayName = 'Box';
