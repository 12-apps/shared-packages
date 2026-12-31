import MuiBox from '@mui/material/Box/index.js';
import type { CSSObject, Theme } from '@mui/material/styles/index.js';
import * as React from 'react';

import type { AppFrameBarSlot, AppFrameBottomBar, AppFrameBreakpoint, AppFrameSpacing } from './AppFrame.base';
import { APP_FRAME_BAR_LAYER, APP_FRAME_END_GUTTER_VAR, APP_FRAME_END_ROOM_VAR, APP_FRAME_GUTTER, APP_FRAME_MAIN_ATTR, APP_FRAME_XXS } from './AppFrame.metrics';
import type { AppFrameColumnProps, AppFrameMainProps, AppFrameProps, AppFrameRowProps } from './AppFrame.types';
import { resolveTestId } from '../../../platform/test-id';
import { rem } from '../../../tokens/relative';

/** The narrowest phones, as the host theme writes a media query: `{ [appFrameXxsQuery(theme)]: … }`. */
export const appFrameXxsQuery = (theme: Theme): string => theme.breakpoints.down(APP_FRAME_XXS.maxWidth + 1);

/** The fixed viewport: the window's height, nothing outside it scrolls. */
function AppFrameRoot({ children, direction = 'column', ...ids }: AppFrameProps): React.JSX.Element {
  return (
    <MuiBox
      data-testid={resolveTestId(ids)}
      sx={{ display: 'flex', flexDirection: direction, height: '100dvh', overflow: 'hidden' }}
    >
      {children}
    </MuiBox>
  );
}

const WIDE_ROW = { display: 'flex', flexDirection: 'row', flex: 1, minHeight: 0, position: 'relative' } as const;
const NO_ROW = { display: 'contents' } as const;

/** The rail and the page side by side; with `contents`, the same element laying nothing out. */
function AppFrameRow({ children, contents = false, ...ids }: AppFrameRowProps): React.JSX.Element {
  return (
    <MuiBox data-testid={resolveTestId(ids)} sx={contents ? NO_ROW : WIDE_ROW}>
      {children}
    </MuiBox>
  );
}

/** The `nav` of the bottom bar, wherever the column holds it: its own child, or inside a bar slot. */
export function barSelector(slots: readonly AppFrameBarSlot[] = []): string {
  const holders = slots.map((slot) => ('testId' in slot ? `[data-testid="${slot.testId}"]` : `[${slot.attribute}]`));
  return ['& > nav', ...holders.map((holder) => `& > ${holder} nav`)].join(', ');
}

/** The bottom bar's full height at the narrowest width, safe area included. */
function xxsBarInset(theme: Theme, compact: boolean): string {
  const height = compact ? APP_FRAME_XXS.compactBarHeight : APP_FRAME_XXS.barHeight;
  return `calc(${theme.typography.pxToRem(height)} + env(safe-area-inset-bottom))`;
}

/** A glyph's size, whichever way it takes it: a font icon from `font-size`, an SVG from its box. */
const glyph = (theme: Theme, px: number): CSSObject => {
  const size = theme.typography.pxToRem(px);
  return { fontSize: size, width: size, height: size };
};

interface ColumnLook {
  bottomInset: string;
  bottomBar: AppFrameBottomBar | null | undefined;
  barSlots: readonly AppFrameBarSlot[] | undefined;
  raisedActionSuffix: string;
  headerTestId: string | undefined;
}

/** The top bar at the narrowest width: smaller gaps and padding, in spacing units. */
function xxsHeaderSx(theme: Theme, headerTestId: string | undefined): CSSObject {
  if (headerTestId === undefined) return {};
  const unit = (units: number): string => theme.spacing(units);
  return {
    [`& [data-testid="${headerTestId}"]`]: {
      gap: unit(APP_FRAME_XXS.headerGap),
      paddingLeft: unit(APP_FRAME_XXS.headerPx),
      paddingRight: unit(APP_FRAME_XXS.headerPx),
      paddingTop: unit(APP_FRAME_XXS.headerPy),
      paddingBottom: unit(APP_FRAME_XXS.headerPy),
      '& > div': { gap: unit(APP_FRAME_XXS.headerGroupGap) },
      '& > div:last-of-type': { gap: unit(APP_FRAME_XXS.headerLastGroupGap) },
    },
  };
}

/** The bar's raised action at the narrowest width: smaller, and lifted less. */
function xxsRaisedSx(theme: Theme, bar: string, suffix: string): CSSObject {
  const raised = bar
    .split(', ')
    .map((nav) => `${nav} button[data-testid$="${suffix}"]`)
    .join(', ');
  const size = theme.typography.pxToRem(APP_FRAME_XXS.raisedSize);
  return {
    [raised]: {
      width: size,
      height: size,
      marginTop: theme.typography.pxToRem(APP_FRAME_XXS.raisedLift),
      '& svg': glyph(theme, APP_FRAME_XXS.raisedGlyph),
    },
  };
}

/**
 * The column's styles: a flex column that takes the room and clips, the
 * `--app-bottom-inset` it publishes, the bottom bar's layer, and the narrowest
 * width's smaller bar, raised action and top bar.
 */
export function columnSx(theme: Theme, look: ColumnLook): CSSObject {
  const bar = barSelector(look.barSlots);
  const docked = look.bottomBar?.docked === true;
  const compact = look.bottomBar?.compact === true;
  return {
    display: 'flex',
    flexDirection: 'column',
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    overflow: 'hidden',
    '--app-bottom-inset': look.bottomInset,
    // Over the page's own stacked content (a sticky footer is 1), under every overlay.
    [bar]: { position: 'relative', zIndex: APP_FRAME_BAR_LAYER },
    [appFrameXxsQuery(theme)]: {
      ...(docked ? { '--app-bottom-inset': xxsBarInset(theme, compact) } : {}),
      ...xxsHeaderSx(theme, look.headerTestId),
      [bar]: { height: xxsBarInset(theme, compact), '& svg': glyph(theme, APP_FRAME_XXS.barGlyph) },
      ...(compact ? {} : xxsRaisedSx(theme, bar, look.raisedActionSuffix)),
    },
  } as CSSObject;
}

/** The page's column, ending in the docked bottom bar. */
function AppFrameColumn({
  children,
  bottomInset = '0px',
  bottomBar,
  barSlots,
  raisedActionSuffix = '-primary',
  headerTestId,
  ...ids
}: AppFrameColumnProps): React.JSX.Element {
  return (
    <MuiBox
      data-testid={resolveTestId(ids)}
      sx={(theme) => columnSx(theme, { bottomInset, bottomBar, barSlots, raisedActionSuffix, headerTestId })}
    >
      {children}
    </MuiBox>
  );
}

/**
 * The end padding, the larger of the gutter and `endRoom`, per breakpoint the
 * gutter sets; none unset. The room is also published on Main as
 * `APP_FRAME_END_ROOM_VAR`, for the bands that bleed into the gutter, and the
 * end gutter it makes, room or not, as `APP_FRAME_END_GUTTER_VAR`, for a
 * `Box` with `bleed="end"`.
 */
function endPadding(p: AppFrameSpacing, endRoom: number | string | undefined): (theme: Theme) => CSSObject {
  return (theme) => {
    const room = endRoom === undefined ? undefined : typeof endRoom === 'number' ? rem(theme, endRoom) : endRoom;
    const gutters: Partial<Record<AppFrameBreakpoint, number>> = typeof p === 'number' ? { xs: p } : p;
    // Both vars from the start, under the first breakpoint `p` sets too: a Main in a Main never reads the outer ones there,
    // and a room pads that much there, as the gutter it publishes says (native pads max(0, room) too).
    const rules: CSSObject = { [APP_FRAME_END_ROOM_VAR]: room ?? '0px', [APP_FRAME_END_GUTTER_VAR]: room ?? '0px', paddingInlineEnd: room };
    for (const [key, units] of Object.entries(gutters) as [AppFrameBreakpoint, number | undefined][]) {
      if (units === undefined) continue;
      const end = room === undefined ? theme.spacing(units) : `max(${theme.spacing(units)}, ${room})`;
      rules[theme.breakpoints.up(key)] = room === undefined ? { [APP_FRAME_END_GUTTER_VAR]: end } : { [APP_FRAME_END_GUTTER_VAR]: end, paddingInlineEnd: end };
    }
    return rules;
  };
}

/**
 * The one scroll region: the `<main>` landmark, its own stacking context at
 * layer 0, so a page's sticky layers rank only against the page and never
 * against the shell around it. The ref reaches the element.
 */
const AppFrameMain = React.forwardRef<HTMLElement, AppFrameMainProps>(
  ({ children, as = 'main', p = APP_FRAME_GUTTER, endRoom, ...ids }, ref) => (
    <MuiBox
      ref={ref}
      component={as}
      data-testid={resolveTestId(ids)}
      {...{ [APP_FRAME_MAIN_ATTR]: '' }}
      sx={[{ position: 'relative', zIndex: 0, flex: 1, minHeight: 0, overflowY: 'auto', p }, endPadding(p, endRoom)]}
    >
      {children}
    </MuiBox>
  ),
);
AppFrameMain.displayName = 'AppFrame.Main';

export const AppFrame = Object.assign(AppFrameRoot, { Row: AppFrameRow, Column: AppFrameColumn, Main: AppFrameMain });
