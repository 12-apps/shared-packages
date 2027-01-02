import { ThemeContext } from '@emotion/react';
import MuiBox, { type BoxProps as MuiBoxProps } from '@mui/material/Box/index.js';
import { keyframes, useTheme } from '@mui/material/styles/index.js';
import type { SxProps, Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import { belowList, containerIdent } from './box-below';
import { belowQuery, outsideQuery } from './box-below-query';
import { columnsCss, trackCss, tracksCss, type GapsOf, type LengthOf } from './box-grid';
import { controlsMarginSx } from './box-controls-margin';
import { parseCorner, parseRem } from './box-corner';
import { cornersLayout } from './box-corners';
import { flowSx, gridBelow, plainReset, plainRole } from './box-flow';
import { warnOfFlow, type FlowUse } from './box-flow.warning';
import { contentTheme } from './box-colors';
import { groundSx, MOTION, roleSx, shadowCssOf, surfaceOf } from './box-roles';
import { hangSx } from './box-hang-css';
import { emptyMark, groupSx } from './box-group';
import { useHover } from './box-hover';
import { liftSx, ringOverLift } from './box-lift';
import { lengthCss } from './box-px-css';
import { inheritedInkSx, wordBreakSx, wordSizeSx } from './box-words';
import { parsePx } from './box-px';
import { writePx } from './box-px-write';
import { isBoxGrid, resolveBoxLayout, ringLayout, splitBoxProps, type BoxLayout } from './box-layout';
import { useKeptEnd } from './use-kept-end';
import type { BoxBaseProps } from './Box.base';
import type { BoxBelow } from './box-below-entry';
import { BOX_DONE_RING } from './Box.metrics';
import type { BoxComponent, BoxProps } from './Box.types';
import { useInside } from '../../../platform/on-page';
import { resolveTestId } from '../../../platform/test-id';
import { wordsInside } from '../../../platform/words-around';
import { useUiTheme } from '../../../provider/use-ui-theme';
import { phoneOrTouchQuery } from '../../../tokens/phone-or-touch';
import { glassOf, paneOf } from '../../../tokens/glass';
import { rem } from '../../../tokens/relative';
import { markHere } from '../../../tokens/words-on-fill';
import { onOwnFill } from '../../../tokens/page-around';
import { APP_FRAME_MAIN_SCOPE, appFrameMainEndBleed } from '../AppFrame/AppFrame.metrics';

/**
 * `sx` is not CSS: it reads a bare number on `padding`, `margin` or `gap` as
 * SPACING UNITS, on `borderRadius` as a multiple of `shape.borderRadius`, and a
 * `width` of `1` or less as a fraction. The resolver's numbers are already px,
 * so every one of them is written as a length string — otherwise a `p={2}` box
 * renders 128px of padding on the web and 16dp on native, which is the one
 * thing this component exists to rule out.
 *
 * Spacing, radius, the border and the outline (`THEME_PX`) are already the host theme's own px (read
 * through `uiThemeFromMui`), so they stay px: through `rem` they would scale
 * twice. `width`/`height`, the size limits and the offsets are the caller's
 * design px, so they go through `rem`, unless spelled `px(N)` (`box-px.ts`). `zIndex` and `aspectRatio` are bare
 * numbers in CSS too and pass through untouched.
 */
const THEME_PX = /^(padding|margin|border|outline)|gap$/iu;
const UNITLESS = /^(flex(Grow|Shrink)?|opacity|aspectRatio|zIndex)$/u;

/** A length that is px by contract: the theme's own, or one spelled `px(N)`. */
const rawPx = (value: number): string => `${value}px`;

/** A string as it is, unless it is a padding's `rem(N)`, which follows the type scale. */
function textOf<T>(theme: Theme, key: string, value: T): T | string {
  const designPx = key.startsWith('padding') ? parseRem(value) : null;
  return designPx === null ? value : rem(theme, designPx);
}

function lengthOf(theme: Theme, key: string, value: number): string | number {
  if (THEME_PX.test(key)) return rawPx(value);
  return UNITLESS.test(key) ? value : rem(theme, value);
}

export function layoutToSx(layout: BoxLayout, theme: Theme): Record<string, string | number> {
  return Object.fromEntries(
    Object.entries(writePx(layout, rawPx)).map(([key, value]) =>
      // `scale` as `transform`, not CSS's own `scale` property, which older browsers (TV ones) lack.
      key === 'scale'
        ? ['transform', `scale(${value})`]
        : [key, typeof value === 'number' ? lengthOf(theme, key, value) : textOf(theme, key, value)],
    ),
  );
}

/** What `write` makes of a prop. One that is not set stays unset, which `sx` writes nothing for. */
const given = <V,>(value: V | undefined, write: (value: V) => string): string | undefined => (value === undefined ? undefined : write(value));

type GridProps = Pick<BoxBaseProps, 'columns' | 'rows' | 'autoRows'>;

/**
 * The grid, as CSS: `columns`, `rows` and `autoRows` as track lists (design px
 * through `rem`). A box it makes a grid (`display`) has its rows packed at the
 * top as native's wrapping row packs them — CSS would otherwise stretch `auto`
 * rows over a tall grid's height.
 */
function gridCss({ columns, rows, autoRows }: GridProps, display: string | false | null, theme: Theme, gapsOf: GapsOf) {
  const lengthOf: LengthOf = (px) => rem(theme, px);
  return {
    display,
    alignContent: display && 'start',
    gridTemplateColumns: given(columns, (tracks) => columnsCss(tracks, lengthOf, gapsOf)),
    gridTemplateRows: given(rows, (tracks) => tracksCss(tracks, lengthOf)),
    gridAutoRows: given(autoRows, (track) => trackCss(track, lengthOf)),
  };
}

/** `container`: a size container its descendants' `below` queries; inline size only, so the box keeps its own height. */
const containerSx = ({ container: name, flow }: BoxBaseProps) =>
  name !== undefined && flow !== 'none' && { containerType: 'inline-size', containerName: containerIdent(name) };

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

/**
 * `bleed="end"`: out through the end gutter of the `AppFrame.Main` it sits in,
 * to Main's very edge under its end room, and padded back; outside a Main, and
 * in a layer portaled out of one, the box keeps its own `mr` and `pr`.
 */
const bleedSx = (bleed: BoxBaseProps['bleed']) => (bleed === 'end' ? appFrameMainEndBleed() : null);

/** The caller's `sx`, and again under the bleed's own scope when the box bleeds, so its `mr` and `pr` still win in a Main. */
const callerSx = (bleed: BoxBaseProps['bleed'], sx: BoxProps['sx']): SxProps<Theme>[] => {
  const list = (Array.isArray(sx) ? sx : [sx]) as SxProps<Theme>[];
  return bleed === 'end' ? [...list, ...list.map((item) => (item ? ({ [APP_FRAME_MAIN_SCOPE]: item } as SxProps<Theme>) : item))] : list;
};

/** The box's own `takesNoRoom`. */
const noRoomSx = (takes: boolean | undefined, noRoom: NoRoom): SxProps<Theme>[] => (takes ? [noRoom(true)] : []);

/** What one `below` entry writes, as CSS. `minTapSize` is a floor under every button and link inside. */
function belowDeclarations(entry: BoxBelow, theme: Theme, gapsOf: GapsOf, grids: string | null, noRoom: NoRoom) {
  const least = given(entry.minTapSize, (size) => lengthCss(theme, size));
  return {
    ...gridCss(entry, isBoxGrid(entry) && grids, theme, gapsOf),
    flexWrap: given(entry.wrap, (wrap) => (wrap ? 'wrap' : 'nowrap')),
    flexDirection: entry.direction,
    paddingRight: textOf(theme, 'paddingRight', given(entry.pr, theme.spacing)),
    ...noRoom(entry.takesNoRoom),
    '& button, & a, & [role="button"]': { minHeight: least, minWidth: least },
  };
}

const GONE = { display: 'none' } as const;

/**
 * `below`: one container query per entry (`belowQuery`). A
 * `phoneOrTouch` entry is the viewport's media query instead
 * (`phoneOrTouchQuery`): a phone or a coarse pointer, whatever the box's width.
 * `hidden` is written after them all: a later entry that makes the box a grid
 * never brings back one that is hidden there.
 */
const belowSx = (entries: readonly BoxBelow[], theme: Theme, gapsOf: GapsOf, grids: string | null, queryOf: (entry: BoxBelow) => string, noRoom: NoRoom) => [
  ...entries.map((entry) => ({ [queryOf(entry)]: belowDeclarations(entry, theme, gapsOf, grids, noRoom) })),
  ...entries.map((entry) => entry.hidden && { [queryOf(entry)]: GONE }),
];

/**
 * `below`'s `show`: the box leaves where NONE of those entries holds, so inside
 * them it keeps the `display` it has (flex, grid, inline) with nothing to restore.
 * Each entry may ask another container, so "none" is one query inside the next.
 */
function showSx(entries: readonly BoxBelow[], theme: Theme) {
  const shows = entries.filter((entry) => entry.show === true);
  return shows.length > 0 && shows.reduceRight<object>((inside, entry) => ({ [outsideQuery(theme, entry)]: inside }), GONE);
}

/** `focusRing`: the ring while the keyboard holds the focus, and only then. */
export function focusRingSx(props: BoxBaseProps, theme: Theme, uiTheme: ReturnType<typeof useUiTheme>): SxProps<Theme>[] {
  return props.focusRing === undefined ? [] : [{ '&:focus-visible': layoutToSx(ringLayout(props.focusRing, uiTheme, theme), theme) }];
}

/**
 * `doneRing`: a box-shadow spread in the theme's `success` that grows to its
 * width and alpha at the peak and shrinks to nothing as it fades. Both ends
 * draw no ring (`both`), so the prop left `true` is harmless; the browser plays
 * it again each time the animation is written anew (`false` to `true`). The
 * animation holds `box-shadow`, so a box's own `shadow` is kept under each frame.
 */
function doneRingSx(theme: Theme, shadow?: string) {
  const { width, alpha: peakAlpha, peakAt, durationMs } = BOX_DONE_RING;
  const ink = markHere(theme, theme.palette.success);
  const under = shadow === undefined ? '' : `, ${shadow}`;
  const still = shadow === undefined ? 'none' : `0 0 0 0 ${glassOf(paneOf(ink, 0))}${under}`;
  const ring = keyframes`
    0% { box-shadow: ${still}; }
    ${peakAt * 100}% { box-shadow: 0 0 0 ${rem(theme, width)} ${glassOf(paneOf(ink, peakAlpha))}${under}; }
    100% { box-shadow: 0 0 0 0 ${glassOf(paneOf(ink, 0))}${under}; }
  `;
  return { [MOTION]: { animation: `${ring} ${durationMs}ms ease both` } };
}

/** The ring around the box, over its own `shadow` or its lift's: its `halo`, which draws itself, or its `doneRing`. */
function ringSx({ halo, doneRing, hover, ...lit }: BoxBaseProps, theme: Theme, uiTheme: ReturnType<typeof useUiTheme>, lifted: boolean) {
  const haloSx = halo?.sx;
  if (!haloSx && !doneRing) return false;
  const ring = (under?: string) => (haloSx ? haloSx(uiTheme, (px) => rem(theme, px), under) : doneRingSx(theme, under));
  const own = shadowCssOf(lit, theme);
  return hover?.lift ? ringOverLift(ring, own, lifted, theme) : ring(own);
}

/** `raised` and `sunken` read the host's named surfaces; a `tint` still wins. */
export function surfaceSx({ bg, tint }: Pick<BoxProps, 'bg' | 'tint'>, muiTheme: Theme): SxProps<Theme>[] {
  const surface = tint === undefined && surfaceOf(bg, muiTheme);
  return surface ? [{ backgroundColor: surface }] : [];
}

/**
 * A {@link BoxCorner} as `sx` reads it, the very value the hand-written `sx`
 * it replaces passed: a number is a multiple of `shape.borderRadius`, a string
 * is CSS, and `rem(N)` is design px through the type scale, as `sxRem(N)`.
 */
function cornerSx(radius: unknown, theme: Theme): SxProps<Theme> | null {
  const corner = parseCorner(radius);
  if (corner === null) return null;
  if (corner.unit === 'x') return { borderRadius: corner.value };
  return { borderRadius: corner.unit === '%' ? `${corner.value}%` : rem(theme, corner.value) };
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

/**
 * What a box does, over its look. `scroll` is one element on the web: it
 * scrolls itself, and only when its content overflows; `"end"` jumps, where a
 * host's smooth `scroll-behavior` would animate it. `inert` is text that cannot
 * be selected, dimmed to the host theme's disabled opacity unless the box
 * `isDimmed` its own way. `focusable` is a place the focus is moved to, never a
 * control, so no ring is drawn there.
 */
const actsSx = ({ scroll, inert, focusable, scrollMarginTop, scrollMarginBottom }: BoxBaseProps, isDimmed: boolean, theme: Theme, spacing: (units: number) => number) => ({
  overflowY: scroll && 'auto',
  scrollBehavior: scroll === 'end' && 'auto',
  userSelect: inert && 'none',
  opacity: inert && !isDimmed ? theme.palette.action.disabledOpacity : undefined,
  '&:focus': focusable && { outline: 'none' },
  scrollMarginTop: given(scrollMarginTop, (units) => rawPx(spacing(units))),
  scrollMarginBottom: given(scrollMarginBottom, (units) => rawPx(spacing(units))),
});

/**
 * The attributes an `inert` box carries: out of reach, and announced as
 * disabled. React 19 takes the boolean; React 18 knows no `inert` and writes
 * only a string (`''` is "present").
 */
const INERT: Record<string, unknown> = { inert: Number.parseInt(React.version, 10) >= 19 || '', 'aria-disabled': true };

/** The attribute a `focusable` box carries: focusable from code, never a Tab stop. */
const FOCUS_TARGET = { tabIndex: -1 } as const;

/**
 * `maxHeight` stays the MUI prop it has always been here (raw px, under the
 * caller's `sx`), so every value MUI takes draws as it did; only
 * `viewportMinus` is written out. A height below 0 is 0 to `calc()`.
 */
function cssMaxHeight(value: BoxProps['maxHeight']): MuiBoxProps['maxHeight'] {
  const minus = (value as { viewportMinus?: number } | null | undefined)?.viewportMinus;
  return minus === undefined ? (value as MuiBoxProps['maxHeight']) : `calc(100dvh - ${minus}px)`;
}

/** A ground the caller's own `style` paints: `Box` does not know what it is. */
const styledFill = (style: React.CSSProperties | undefined): boolean => ![undefined, 'transparent'].includes(style?.backgroundColor);

/** The theme the content reads: a box that is not drawn (`flow="none"`) paints no ground, so its words stay on the one around it. */
const themeInside = (theme: Theme, layout: BoxBaseProps, style: React.CSSProperties | undefined, painted: string | undefined): Theme =>
  layout.flow === 'none' ? theme : styledFill(style) ? onOwnFill(theme) : contentTheme(theme, layout, painted);

/** An `<img>`, an `<input>` or a box of raw HTML takes no child, not even a provider with nothing in it. */
const inTheme = (theme: object, layout: BoxBaseProps, children: React.ReactNode): React.ReactNode => children === undefined || children === null ? children : <ThemeContext.Provider value={theme}>{wordsInside(layout, children)}</ThemeContext.Provider>;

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
    const { layout: own, rest } = splitBoxProps(props);
    const [layout, pointer, lifted] = useHover(own, props);
    const boxLayout = resolveBoxLayout(layout, theme, muiTheme);
    // The rem gap first: written after `rowGap`, the `gap` shorthand would reset it.
    const resolved = { ...remGapSx(layout.gap, muiTheme), ...layoutToSx(boxLayout, muiTheme) } as SxProps<Theme>;
    const testId = resolveTestId(layout);
    // Mounted whatever the ground is: a box that turns `inverse` keeps its content's state.
    const contents = themeInside(muiTheme, layout, props.style, boxLayout.backgroundColor);
    const inside = useInside(contents, muiTheme);
    const gapsOf = gapsIn(layout, theme, muiTheme);
    const queryOf = (entry: BoxBelow): string => (entry.phoneOrTouch === true ? phoneOrTouchQuery(muiTheme) : belowQuery(muiTheme, entry));
    const boxRef = useKeptEnd(layout.scroll === 'end', ref, layout.revealKey);
    const noRoom = noRoomOf(layout, boxLayout.marginBottom, muiTheme);
    checkFlow(props);
    const entries = belowList(layout.below);
    const merged = [
      layout.plain && { listStyle: 'none' },
      resolved,
      ...inkSx(props.color, muiTheme, contents),
      ...wordBreakSx(layout.text),
      ...wordSizeSx(muiTheme, layout.text),
      cornerSx(layout.radius, muiTheme),
      // Again over a spelled corner, whose `borderRadius` resets all four.
      parseCorner(layout.radius) !== null && layoutToSx(cornersLayout(layout.corners, theme), muiTheme),
      isBoxGrid(layout) && gridCss({ ...layout, columns: layout.columns ?? 1 }, 'grid', muiTheme, gapsOf),
      flowSx(layout),
      containerSx(layout),
      ...surfaceSx(layout, muiTheme),
      ...roleSx(layout, muiTheme),
      groundSx(layout, theme),
      hangSx(muiTheme, layout.hang),
      actsSx(layout, boxLayout.opacity !== undefined || layout.grayscale === 'faded', muiTheme, theme.spacing),
      controlsMarginSx(layout.controlsScrollMargin, theme),
      ...focusRingSx(layout, muiTheme, theme),
      liftSx(lifted, Boolean(layout.scroll), boxLayout, muiTheme),
      ringSx(layout, muiTheme, theme, lifted),
      ...noRoomSx(layout.takesNoRoom, noRoom),
      bleedSx(layout.bleed),
      ...belowSx(entries, muiTheme, gapsOf, gridBelow(layout), queryOf, noRoom),
      ...groupSx(layout, contents, queryOf),
      showSx(entries, muiTheme),
      // The box sets a `display` of its own, which the `hidden` attribute alone would lose to.
      props.hidden && { display: 'none' },
      ...callerSx(layout.bleed, sx),
    ] as SxProps<Theme>;

    return (
      <MuiBox ref={boxRef} sx={merged} data-testid={testId} role={plainRole(layout.plain, props.component)} {...plainReset(layout.plain)} {...(layout.inert && INERT)} {...(layout.focusable && FOCUS_TARGET)} {...emptyMark(layout.hideWhenEmpty)} maxHeight={cssMaxHeight(maxHeight)} {...rest} {...pointer}>
        {inTheme(inside, layout, children)}
      </MuiBox>
    );
  },
);

BoxElementView.displayName = 'Box';

/** Typed by {@link BoxComponent}: `component` with each element's own attributes, and `radius` corners. */
export const Box = BoxElementView as BoxComponent;
