import type { CSSObject, SxProps, Theme } from '@mui/material/styles/index.js';

import { groundFieldEdge } from '../../../tokens/field-edge';
import { rem } from '../../../tokens/relative';
import { geometryOf } from '../../form/Switch/Switch.metrics';
import { CARD_BORDER_WIDTH, CARD_RADIUS_UNITS } from '../Card/Card.metrics';

import {
  SETTING_CARD,
  SETTING_GROUP_INACTIVE_OPACITY,
  SETTING_HINT_GLYPH_TOP,
  SETTING_SPACE,
  SUMMARY_MAX_LINES,
} from './SettingCard.metrics';
import { ownPaper } from '../../../tokens/own-paper';

export { SUMMARY_MAX_LINES } from './SettingCard.metrics';

/**
 * The attribute an open `SettingCard` carries, which `SettingGrid` reads to
 * give it the whole row. An attribute rather than a class so a host's wrapper
 * around the card can be matched with `:has()` as well.
 */
export const SETTING_CARD_OPEN_ATTR = 'data-setting-card-open';

/** `sx` as MUI documents it for composition: the component's own first, the caller's after. */
export const withCallerSx = (
  own: SxProps<Theme>,
  sx: SxProps<Theme> | undefined,
): SxProps<Theme> => [own, ...(Array.isArray(sx) ? sx : [sx])] as SxProps<Theme>;

/**
 * The card surface — `Card`'s outlined hairline and medium radius, so a
 * settings screen and a content screen are drawn with one kit.
 *
 * `height: 100%` is what turns the grid's per-row stretch into equal-height
 * cards: a grid item stretches, but a card that sized itself to its content
 * would not fill the item it sits in.
 *
 * `gridColumn: 1 / -1` while open is the full-row span. It lives on the card,
 * not only in the grid's CSS, so it also holds when the card sits in a host's
 * own grid. Outside a grid the property does nothing.
 */
export const surfaceStyles = (theme: Theme, open: boolean): CSSObject => ({
  boxSizing: 'border-box',
  height: '100%',
  minWidth: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(SETTING_SPACE.cardGap),
  padding: theme.spacing(SETTING_SPACE.cardPadding),
  ...ownPaper(theme),
  border: `${CARD_BORDER_WIDTH}px solid ${open ? theme.palette.primary.main : theme.palette.divider}`,
  borderRadius: theme.spacing(CARD_RADIUS_UNITS.lg),
  boxShadow: open ? theme.shadows[4] : 'none',
  transition: theme.transitions.create(['border-color', 'box-shadow'], {
    duration: theme.transitions.duration.short,
  }),
  ...(open ? { gridColumn: '1 / -1' } : {}),
});

/** A `row` toggle: the card's content with none of its surface. */
export const flatStyles = (theme: Theme): CSSObject => ({
  display: 'flex',
  flexDirection: 'column',
  gap: theme.spacing(SETTING_SPACE.rowGap),
  padding: theme.spacing(SETTING_SPACE.rowPaddingY, 0),
  minWidth: 0,
});

export const headerStyles = (theme: Theme): CSSObject => ({
  display: 'flex',
  alignItems: 'center',
  gap: rem(theme, SETTING_CARD.iconGap),
  minWidth: 0,
});

/**
 * The title names its colour rather than inheriting it: a card rendered under
 * a theme other than the page's (a dark panel on a light page) would otherwise
 * take the page's text colour onto its own surface.
 */
export const titleStyles = (theme: Theme): CSSObject => ({
  ...theme.typography.subtitle1,
  fontWeight: theme.typography.fontWeightMedium,
  color: theme.palette.text.primary,
  margin: 0,
  minWidth: 0,
  overflowWrap: 'anywhere',
});

/**
 * Two lines at most, cut with an ellipsis. Visual only: the whole sentence stays
 * in the DOM, so a switch that is `aria-describedby` it still reads all of it.
 */
export const clampStyles: CSSObject = {
  display: '-webkit-box',
  WebkitLineClamp: SUMMARY_MAX_LINES,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
};

/** A closed card's value: two lines at most, the rest behind the [i]. */
export const summaryStyles = (theme: Theme): CSSObject => ({
  ...theme.typography.body2,
  color: theme.palette.text.secondary,
  margin: 0,
  ...clampStyles,
});

/** A switch card's explanation; `SettingSwitchBlock` clamps it (see `clampStyles`). */
export const descriptionStyles = (theme: Theme): CSSObject => ({
  ...theme.typography.body2,
  color: theme.palette.text.secondary,
  margin: 0,
});

/** The inactive group's hint: a glyph and the sentence, so it does not read as a second summary. */
export const hintStyles = (theme: Theme): CSSObject => ({
  ...descriptionStyles(theme),
  display: 'flex',
  alignItems: 'flex-start',
  gap: theme.spacing(SETTING_SPACE.hintGap),
  // Centre the 16px glyph on the first 20px line; later lines wrap under the text.
  '& > svg': { flexShrink: 0, marginTop: rem(theme, SETTING_HINT_GLYPH_TOP) },
});

export const errorStyles = (theme: Theme): CSSObject => ({
  ...theme.typography.body2,
  color: theme.palette.error.main,
  margin: 0,
});

export const actionsStyles = (theme: Theme): CSSObject => ({
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'flex-end',
  gap: theme.spacing(SETTING_SPACE.actionsGap),
  marginTop: 'auto',
});

export const iconStyles = (theme: Theme): CSSObject => ({
  display: 'inline-flex',
  flexShrink: 0,
  color: theme.palette.text.secondary,
});

/**
 * A group's dependent rows: indented under the main switch, with a rule down
 * their left edge so the "belongs to" reads without words. While the main
 * switch is off they fade — and `inert` (set by the component) is what makes
 * them unreachable; opacity alone would only make them look it.
 */
export const dependentsStyles = (theme: Theme, active: boolean): CSSObject => ({
  display: 'flex',
  flexDirection: 'column',
  marginLeft: rem(theme, SETTING_CARD.groupIndent / 2),
  paddingLeft: rem(theme, SETTING_CARD.groupIndent / 2),
  borderLeft: `${rem(theme, SETTING_CARD.groupRuleWidth)} solid ${theme.palette.divider}`,
  opacity: active ? 1 : SETTING_GROUP_INACTIVE_OPACITY,
  transition: theme.transitions.create('opacity', { duration: theme.transitions.duration.short }),
});

/**
 * What a setting's switch draws on top of `Switch`'s own look (FUT-6181).
 *
 * - **Resting track: `groundFieldEdge`.** `Switch` rests on `action.disabled`,
 *   which measured 2.12:1 on a light card and 2.67:1 on a dark one: an OFF
 *   setting read as a greyed-out one. The library's measured control boundary
 *   fixes that, resolved against BOTH grounds a setting's switch is drawn on:
 *   `background.paper` (a `card`) and `background.default` (a `row` has no
 *   surface, so it sits on the page). Against paper alone, a tinted page
 *   measured 2.98:1 by day and 2.20:1 by night. Where the page is the paper
 *   the tone is `fieldEdge`'s, unchanged. Both variants take the one tone, so
 *   a `card` and a `row` on one screen draw the same OFF switch. The checked
 *   track keeps the brand fill: its selector is more specific than this one.
 * - **Focus: an ink ring round the track.** `Switch` rings the thumb with its
 *   colour at 20%, 1.2:1 on a light card. `text.primary` clears 3:1 against
 *   the card in both modes whatever the brand, and the offset puts the card
 *   between the ring and the track.
 * - **Hit box: the track, no wider.** MUI sizes the hidden input at 300% of
 *   the thumb and starts it 100% to the left, so on a checked `md` switch it
 *   reached 24 px past the track's end — past the card's 20 px padding, where
 *   a tap outside the card flipped the setting. It now spans the track: from
 *   the start at rest, and moved back by the thumb's travel once checked. The
 *   numbers are `Switch.metrics`'s `md`, the size this block draws.
 */
export const settingSwitchStyles = (theme: Theme): CSSObject => {
  const { width, thumbSize, padding } = geometryOf('md');
  const travel = width - thumbSize - padding * 2;

  return {
    '& .MuiSwitch-track': { backgroundColor: groundFieldEdge(theme) },
    '& .MuiSwitch-switchBase .MuiSwitch-input': { left: 0, width: rem(theme, width) },
    '& .MuiSwitch-switchBase.Mui-checked .MuiSwitch-input': { left: rem(theme, -travel) },
    '& .MuiSwitch-switchBase.Mui-focusVisible .MuiSwitch-thumb': { border: 0 },
    '& .MuiSwitch-switchBase.Mui-focusVisible + .MuiSwitch-track': {
      outline: `${rem(theme, SETTING_CARD.switchFocusRingWidth)} solid ${theme.palette.text.primary}`,
      outlineOffset: rem(theme, SETTING_CARD.switchFocusRingOffset),
    },
  };
};

/** A toggle whose whole surface flips it says so with the pointer — only while a tap can flip it: enabled, not saving. */
export const rowTapStyles = (enabled: boolean): CSSObject => (enabled ? { cursor: 'pointer' } : {});
