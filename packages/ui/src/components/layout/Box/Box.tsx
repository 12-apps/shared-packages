import { ThemeContext } from '@emotion/react';
import MuiBox, { type BoxProps as MuiBoxProps } from '@mui/material/Box/index.js';
import { alpha, keyframes, useTheme } from '@mui/material/styles/index.js';
import type { SxProps, Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { belowList, belowOverrides, containerIdent } from './box-below';
import { belowQuery, outsideQuery } from './box-below-query';
import { columnsCss, resolveBoxGrid, tracksCss, type GapsOf, type LengthOf } from './box-grid';
import { controlsMarginSx } from './box-controls-margin';
import { parseCorner, parseRem } from './box-corner';
import { flowSx, gridBelow, plainReset, plainRole } from './box-flow';
import { warnOfFlow, type FlowUse } from './box-flow.warning';
import { contentTheme } from './box-colors';
import { roleSx, shadowCssOf } from './box-roles';
import { parsePx } from './box-px';
import { inheritedInkSx } from './box-words';
import { writePx } from './box-px-write';
import { resolveBoxLayout, ringLayout, splitBoxProps, type BoxLayout } from './box-layout';
import { useKeptEnd } from './use-kept-end';
import type { BoxBaseProps } from './Box.base';
import type { BoxBelow } from './box-below-entry';
import { BOX_DONE_RING } from './Box.metrics';
import type { BoxComponent, BoxProps } from './Box.types';
import { useInside } from '../../../platform/on-page';
import { resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme';
import { phoneOrTouchQuery } from '../../../tokens/phone-or-touch';
import { rem } from '../../../tokens/relative';
import { onOwnFill } from '../../../tokens/page-around';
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
 * design px, so they go through `rem`, unless spelled `px(N)` (`box-px.ts`). `zIndex` and `aspectRatio` are bare
 * numbers in CSS too and pass through untouched.
 */
const PX_KEYS = new Set<keyof BoxLayout>([
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'marginTop', 'marginRight', 'marginBottom', 'marginLeft',
  'gap', 'rowGap', 'columnGap', 'borderRadius', 'borderWidth',
  'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
  'outlineWidth', 'outlineOffset',
]);
const DESIGN_PX_KEYS = new Set<keyof BoxLayout>([
  'width', 'height', 'minHeight', 'minWidth', 'maxWidth', 'flexBasis', 'top', 'right', 'bottom', 'left',
]);

/** A length that is px by contract: the theme's own, or one spelled `px(N)`. */
const rawPx = (value: number): string => `${value}px`;

/** A string as it is, unless it is a padding's `rem(N)`, which follows the type scale. */
function textOf<T>(theme: Theme, key: string, value: T): T | string {
  const designPx = key.startsWith('padding') ? parseRem(value) : null;
  return designPx === null ? value : rem(theme, designPx);
}

function lengthOf(theme: Theme, key: keyof BoxLayout, value: number): string | number {
  if (DESIGN_PX_KEYS.has(key)) return rem(theme, value);
  return PX_KEYS.has(key) ? rawPx(value) : value;
}

export function layoutToSx(layout: BoxLayout, theme: Theme): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(writePx(layout, rawPx)).map(([key, value]) =>
      // `scale` as `transform`, not CSS's own `scale` property, which older browsers (TV ones) lack.
      key === 'scale'
        ? ['transform', `scale(${value})`]
        : [key, typeof value === 'number' ? lengthOf(theme, key as keyof BoxLayout, value) : textOf(theme, key, value)],
    ),
  );
}

/**
 * The grid, as CSS: `columns`, `rows` and `autoRows` as track lists (design px
 * through `rem`), its rows packed at the top as native's wrapping row packs
 * them — CSS would otherwise stretch `auto` rows over a tall grid's height.
 */
function gridSx(props: BoxBaseProps, theme: Theme, gapsOf: GapsOf): SxProps<Theme>[] {
  const grid = resolveBoxGrid(props);
  if (grid === null) return [];
  const lengthOf: LengthOf = (px) => rem(theme, px);
  return [{
    display: 'grid',
    gridTemplateColumns: columnsCss(grid.columns, lengthOf, gapsOf),
    ...(grid.rows === undefined ? {} : { gridTemplateRows: tracksCss(grid.rows, lengthOf) }),
    ...(grid.autoRows === undefined ? {} : { gridAutoRows: tracksCss([grid.autoRows], lengthOf) }),
    alignContent: 'start',
  }];
}

/** `container`: a size container its descendants' `below` queries; inline size only, so the box keeps its own height. */
const containerSx = ({ container: name, flow }: BoxBaseProps): SxProps<Theme>[] =>
  name === undefined || flow === 'none' ? [] : [{ containerType: 'inline-size', containerName: containerIdent(name) }];

/** `columns` or `rows` makes the box a grid, in a `below` entry too. */
const gridsBox = (entry: BoxBelow): boolean => entry.columns !== undefined || entry.rows !== undefined;

/** The floor under every button and link inside: design px through `rem`, a `px(N)` that very px. */
function tapFloorSx(size: BoxBelow['minTapSize'], theme: Theme): Record<string, Record<string, string>> {
  if (size === undefined) return {};
  const px = parsePx(size);
  const least = px === null ? rem(theme, Number(size)) : rawPx(px);
  return { '& button, & a, & [role="button"]': { minHeight: least, minWidth: least } };
}

/** What `takesNoRoom` writes, on the box or in a `below` entry: nothing when unsaid, or for a box it cannot pull up. */
type NoRoom = (takes: boolean | undefined) => Record<string, string>;

/**
 * `takesNoRoom`: a `sticky` box's margin below is less its own height, so what
 * follows starts where it does. Off, the margin is the box's own again.
 */
function noRoomOf({ position, height }: BoxBaseProps, marginBottom: BoxLayout['marginBottom'], theme: Theme): NoRoom {
  const px = parsePx(height);
  const pulls = position === 'sticky' && (px !== null || typeof height === 'number');
  return (takes): Record<string, string> => {
    if (!pulls || takes === undefined) return {};
    if (takes) return { marginBottom: `calc(-1 * ${px === null ? rem(theme, Number(height)) : rawPx(px)})` };
    return { marginBottom: typeof marginBottom === 'number' ? rawPx(marginBottom) : (marginBottom ?? '0px') };
  };
}

/** The box's own `takesNoRoom`. */
const noRoomSx = (takes: boolean | undefined, noRoom: NoRoom): SxProps<Theme>[] => (takes ? [noRoom(true)] : []);

/** What one `below` entry writes, as CSS. */
function belowDeclarations(entry: BoxBelow, theme: Theme, gapsOf: GapsOf, grids: string | null, noRoom: NoRoom): Record<string, string | Record<string, string>> {
  const props = belowOverrides(entry);
  return {
    ...(grids !== null && gridsBox(entry) ? { display: grids, alignContent: 'start' } : {}),
    ...(props.wrap === undefined ? {} : { flexWrap: props.wrap ? 'wrap' : 'nowrap' }),
    ...(props.direction === undefined ? {} : { flexDirection: props.direction }),
    ...(props.columns === undefined ? {} : { gridTemplateColumns: columnsCss(props.columns, (px) => rem(theme, px), gapsOf) }),
    ...(props.rows === undefined ? {} : { gridTemplateRows: tracksCss(props.rows, (px) => rem(theme, px)) }),
    ...(props.pr === undefined ? {} : { paddingRight: textOf(theme, 'paddingRight', theme.spacing(props.pr)) }),
    ...(entry.hidden ? { display: 'none' } : {}),
    ...noRoom(entry.takesNoRoom),
    ...tapFloorSx(entry.minTapSize, theme),
  };
}

/**
 * `below`: one container query per entry (`belowQuery`). A
 * `phoneOrTouch` entry is the viewport's media query instead
 * (`phoneOrTouchQuery`): a phone or a coarse pointer, whatever the box's width.
 */
function belowSx(below: BoxBaseProps['below'], theme: Theme, gapsOf: GapsOf, grids: string | null, noRoom: NoRoom): SxProps<Theme>[] {
  const entries = belowList(below);
  const queryOf = (entry: BoxBelow): string => (entry.phoneOrTouch === true ? phoneOrTouchQuery(theme) : belowQuery(theme, entry));
  // A later entry that makes the box a grid never brings back one that is hidden there.
  const hides = grids !== null && entries.some(gridsBox) ? entries.filter((entry) => entry.hidden) : [];
  return [
    ...entries.map((entry) => ({ [queryOf(entry)]: belowDeclarations(entry, theme, gapsOf, grids, noRoom) })),
    ...hides.map((entry) => ({ [queryOf(entry)]: { display: 'none' } })),
  ];
}

/**
 * `below`'s `show`: the box leaves where NONE of those entries holds, so inside
 * them it keeps the `display` it has (flex, grid, inline) with nothing to restore.
 * Each entry may ask another container, so "none" is one query inside the next.
 */
function showSx(below: BoxBaseProps['below'], theme: Theme): SxProps<Theme>[] {
  const shows = belowList(below).filter((entry) => entry.show === true);
  if (shows.length === 0) return [];
  return [shows.reduceRight<Record<string, unknown>>((inside, entry) => ({ [outsideQuery(theme, entry)]: inside }), { display: 'none' }) as SxProps<Theme>];
}

/** `focusRing`: the ring while the keyboard holds the focus, and only then. */
export function focusRingSx(props: BoxBaseProps, theme: Theme, uiTheme: ReturnType<typeof useUiTheme>): SxProps<Theme>[] {
  return props.focusRing === undefined ? [] : [{ '&:focus-visible': layoutToSx(ringLayout(props.focusRing, uiTheme), theme) }];
}

/** Motion only for a reader who has not asked for less: with less, `doneRing` draws nothing. */
const MOTION = '@media (prefers-reduced-motion: no-preference)';

/**
 * `doneRing`: a box-shadow spread in the theme's `success` that grows to its
 * width and alpha at the peak and shrinks to nothing as it fades. Both ends
 * draw no ring (`both`), so the prop left `true` is harmless; the browser plays
 * it again each time the animation is written anew (`false` to `true`). The
 * animation holds `box-shadow`, so a box's own `shadow` is kept under each frame.
 */
function doneRingSx(theme: Theme, shadow?: string): SxProps<Theme>[] {
  const { width, alpha: peakAlpha, peakAt, durationMs } = BOX_DONE_RING;
  const ink = theme.palette.success.main;
  const under = shadow === undefined ? '' : `, ${shadow}`;
  const still = shadow === undefined ? 'none' : `0 0 0 0 ${alpha(ink, 0)}${under}`;
  const ring = keyframes`
    0% { box-shadow: ${still}; }
    ${peakAt * 100}% { box-shadow: 0 0 0 ${rem(theme, width)} ${alpha(ink, peakAlpha)}${under}; }
    100% { box-shadow: 0 0 0 0 ${alpha(ink, 0)}${under}; }
  `;
  return [{ [MOTION]: { animation: `${ring} ${durationMs}ms ease both` } }];
}

/** The ring around the box, over its own `shadow`: its `halo`, which draws itself, or its `doneRing`. */
function ringSx({ halo, doneRing, shadow }: BoxBaseProps, theme: Theme, uiTheme: ReturnType<typeof useUiTheme>): SxProps<Theme>[] {
  const under = shadowCssOf(shadow, theme);
  if (halo?.sx) return [halo.sx(uiTheme, (px) => rem(theme, px), under)];
  return doneRing ? doneRingSx(theme, under) : [];
}

/** `raised` and `sunken` read the host's named surfaces, which only the MUI theme carries; a `tint` still wins. */
export function surfaceSx({ bg, tint }: Pick<BoxProps, 'bg' | 'tint'>, muiTheme: Theme): SxProps<Theme>[] {
  return tint === undefined && (bg === 'raised' || bg === 'sunken') ? [{ backgroundColor: surfaces(muiTheme)[bg] }] : [];
}

/**
 * A {@link BoxCorner} as `sx` reads it, the very value the hand-written `sx`
 * it replaces passed: a number is a multiple of `shape.borderRadius`, a string
 * is CSS, and `rem(N)` is design px through the type scale, as `sxRem(N)`.
 */
function cornerSx(radius: unknown, theme: Theme): SxProps<Theme>[] {
  const corner = parseCorner(radius);
  if (corner === null) return [];
  if (corner.unit === 'x') return [{ borderRadius: corner.value }];
  return [{ borderRadius: corner.unit === '%' ? `${corner.value}%` : rem(theme, corner.value) }];
}

/** `gap` in rem when it is spelled `rem(N)`, as `sxRem(N)`, and nothing for any other value. */
function remGapSx(gap: unknown, theme: Theme, count = 1): { gap?: string } {
  const parsed = parseCorner(gap);
  return parsed?.unit === 'rem' ? { gap: rem(theme, parsed.value * count) } : {};
}

/** So many of this box's own column gaps, as CSS. */
function gapsIn(layout: BoxBaseProps, theme: ReturnType<typeof useUiTheme>, muiTheme: Theme): GapsOf {
  const own = layout.columnGap ?? layout.gap ?? 0;
  return (count) => remGapSx(own, muiTheme, count).gap ?? `${theme.spacing(own * count)}px`;
}

/** `scroll` is one element on the web: it scrolls itself, and only when its content overflows. */
const SCROLLS = { overflowY: 'auto' } as const;

/** `scroll="end"` jumps: a host's smooth `scroll-behavior` would animate it. */
const KEEPS_END = { scrollBehavior: 'auto' } as const;

/**
 * `inert`'s look: text that cannot be selected, dimmed to the host theme's
 * disabled opacity unless the box sets an `opacity` of its own or is `grayscale="faded"` (that one is drawn).
 */
const inertLook = (theme: Theme, ownLook: boolean) =>
  ownLook ? ({ userSelect: 'none' } as const) : ({ opacity: theme.palette.action.disabledOpacity, userSelect: 'none' } as const);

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
 * `maxHeight` stays the MUI prop it has always been here (raw px, under the
 * caller's `sx`), so every value MUI takes draws as it did; only
 * `viewportMinus` is written out. A height below 0 is 0 to `calc()`.
 */
function cssMaxHeight(value: BoxProps['maxHeight']): MuiBoxProps['maxHeight'] {
  const minus = typeof value === 'object' && value !== null && 'viewportMinus' in value ? value.viewportMinus : undefined;
  return minus === undefined ? (value as MuiBoxProps['maxHeight']) : `calc(100dvh - ${minus}px)`;
}

/** A ground the caller's own `style` paints: `Box` does not know what it is. */
const styledFill = (style: React.CSSProperties | undefined): boolean => ![undefined, 'transparent'].includes(style?.backgroundColor);

/** The theme the content reads: a box that is not drawn (`flow="none"`) paints no ground, so its words stay on the one around it. */
const themeInside = (theme: Theme, layout: BoxBaseProps, style: React.CSSProperties | undefined, painted: string | undefined): Theme =>
  layout.flow === 'none' ? theme : styledFill(style) ? onOwnFill(theme) : contentTheme(theme, layout, painted);

/** An `<img>`, an `<input>` or a box of raw HTML takes no child, not even a provider with nothing in it. */
const inTheme = (theme: object, children: React.ReactNode): React.ReactNode => children === undefined || children === null ? children : <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;

/** The ink the words inherit, unless the caller names one. */
const inkSx = (color: BoxProps['color'], theme: Theme, inside: Theme) => (color === undefined ? inheritedInkSx(theme, inside) : []);

/** Development only: the condition is written out so that a bundler drops the warning whole from a production build. */
function checkFlow(use: FlowUse): void {
  if (process.env.NODE_ENV !== 'production') warnOfFlow(use);
}

/**
 * The web `Box`: MUI's, with the neutral layout props resolved into `sx` ahead
 * of whatever `sx` the caller adds — so the caller's escape hatch still wins.
 */
const BoxElementView = React.forwardRef<HTMLDivElement, BoxProps>(
  ({ children, sx, maxHeight, ...props }, ref) => {
    const theme = useUiTheme();
    const muiTheme = useTheme();
    const { layout, rest } = splitBoxProps(props);
    const boxLayout = resolveBoxLayout(layout, theme);
    // The rem gap first: written after `rowGap`, the `gap` shorthand would reset it.
    const resolved = { ...remGapSx(layout.gap, muiTheme), ...layoutToSx(boxLayout, muiTheme) } as SxProps<Theme>;
    const testId = resolveTestId(layout);
    // Mounted whatever the ground is: a box that turns `inverse` keeps its content's state.
    const contents = themeInside(muiTheme, layout, props.style, boxLayout.backgroundColor);
    const inside = useInside(contents, muiTheme);
    const gapsOf = gapsIn(layout, theme, muiTheme);
    const boxRef = useKeptEnd(layout.scroll === 'end', ref);
    const noRoom = noRoomOf(layout, boxLayout.marginBottom, muiTheme);
    checkFlow(props);
    const merged: SxProps<Theme> = [
      layout.plain && { listStyle: 'none' },
      resolved,
      ...inkSx(props.color, muiTheme, contents),
      ...cornerSx(layout.radius, muiTheme),
      ...gridSx(layout, muiTheme, gapsOf),
      flowSx(layout),
      ...containerSx(layout),
      ...surfaceSx(layout, muiTheme),
      ...roleSx(layout, muiTheme),
      ...(layout.scroll ? [SCROLLS] : []),
      ...(layout.scroll === 'end' ? [KEEPS_END] : []),
      ...(layout.inert ? [inertLook(muiTheme, boxLayout.opacity !== undefined || layout.grayscale === 'faded')] : []),
      ...(layout.focusable ? [FOCUS_TARGET] : []),
      ...(layout.scrollMarginTop === undefined ? [] : [{ scrollMarginTop: `${theme.spacing(layout.scrollMarginTop)}px` }]),
      ...controlsMarginSx(layout.controlsScrollMargin, theme),
      ...focusRingSx(layout, muiTheme, theme),
      ...ringSx(layout, muiTheme, theme),
      ...noRoomSx(layout.takesNoRoom, noRoom),
      ...belowSx(layout.below, muiTheme, gapsOf, gridBelow(layout), noRoom),
      ...showSx(layout.below, muiTheme),
      ...(Array.isArray(sx) ? sx : sx === undefined ? [] : [sx]),
    ] as SxProps<Theme>;

    return (
      <MuiBox ref={boxRef} sx={merged} data-testid={testId} role={plainRole(layout.plain, props.component)} {...plainReset(layout.plain)} {...inertAttributes(layout.inert)} {...focusTargetAttributes(layout.focusable)} maxHeight={cssMaxHeight(maxHeight)} {...rest}>
        {inTheme(inside, children)}
      </MuiBox>
    );
  },
);

BoxElementView.displayName = 'Box';

/** Typed by {@link BoxComponent}: `component` with each element's own attributes, and `radius` corners. */
export const Box = BoxElementView as BoxComponent;
