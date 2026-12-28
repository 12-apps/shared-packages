import type { SxProps, Theme } from '@mui/material/styles/index.js';

import type { ToggleGroupTone } from './ToggleGroup.base';
import { framedFrameSx } from './ToggleGroup.framed';
import { framedFrameVariantSx } from './ToggleGroup.framed-variants';
import { leastWidthPx, SEGMENT_FRAME, segmentPart, type SegmentPart } from './ToggleGroup.metrics';
import type { ToggleGroupProps } from './ToggleGroup.types';
import { fieldDisabledOf, fieldGroundOf, fieldLineOf, surfaceDisabledOf } from './ToggleGroup.tones';
import { FIELD_BORDER_WIDTH } from '../../../tokens/field-height.core';
import { rem } from '../../../tokens/relative';

/**
 * Each part, at a weight past every rule the group and its buttons carry:
 * three class repeats beat `.MuiToggleButtonGroup-grouped:not(…)` and the
 * button's own `.Mui-selected:hover`, and `!important` meets the group's
 * `margin` and `border-radius !important` on `.MuiToggleButtonGroup-grouped` —
 * what left each part a rounded box of its own inside the frame (R2-1). These
 * are the rules the screens wrote by hand in `sx` before the library carried
 * the look, unchanged, so a screen moving onto `look` draws the same pixels.
 */
const PART = '& .MuiToggleButtonGroup-grouped.MuiToggleButtonGroup-grouped.MuiToggleButtonGroup-grouped';
const NEXT = '.MuiToggleButtonGroup-grouped';

interface Fill {
  main: string;
  contrastText: string;
}

function tonePaint(theme: Theme, tone: ToggleGroupTone): { line: string; ground: string; hover: string } {
  if (tone === 'field') {
    const ground = fieldGroundOf(theme.palette);
    return { line: fieldLineOf(theme.palette), ground, hover: ground };
  }
  return { line: theme.palette.divider, ground: theme.palette.background.paper, hover: theme.palette.action.hover };
}

/** The group's `sx` for a `segmented` or `fit` look. */
export function segmentedSx(
  theme: Theme,
  look: 'segmented' | 'fit',
  tone: ToggleGroupTone,
  part: SegmentPart,
  fill: Fill,
  fullWidth: boolean,
): Record<string, unknown> {
  const paint = tonePaint(theme, tone);
  const fit = look === 'fit';
  return {
    ...frameSx(theme, fit, fullWidth, paint.line),
    [PART]: partSx(theme, fit, part, paint.ground),
    ...seamSx(theme, tone, part, fill, paint),
  };
}

const lineOf = (colour: string): string => `${FIELD_BORDER_WIDTH}px solid ${colour}`;

/** The one frame round the parts. */
function frameSx(theme: Theme, fit: boolean, fullWidth: boolean, line: string): Record<string, unknown> {
  return {
    display: fit ? 'inline-flex' : 'flex',
    width: fit || !fullWidth ? 'auto' : '100%',
    ...(fit ? { maxWidth: '100%' } : {}),
    border: lineOf(line),
    borderRadius: rem(theme, SEGMENT_FRAME.radius),
    overflow: 'hidden',
  };
}

/** One part: no frame of its own, the look's size, the tone's ground. */
function partSx(theme: Theme, fit: boolean, part: SegmentPart, ground: string): Record<string, unknown> {
  const wrapSx = part.nowrap ? { whiteSpace: 'nowrap' } : {};
  const lineSx = part.lineHeight === undefined ? {} : { lineHeight: part.lineHeight, textAlign: 'center', textTransform: 'none' };
  // Spacing units: MUI's `px`/`py` read them on the theme's spacing scale.
  const spacingSx = { px: part.px, ...(part.py === 0 ? {} : { py: part.py }) };
  const typeSx = part.fontSize === undefined ? {} : { fontSize: rem(theme, part.fontSize), fontWeight: 500, textWrap: 'balance' };
  return {
    flex: fit ? '0 1 auto' : '1 1 0',
    minWidth: part.minWidth === 0 ? 0 : rem(theme, part.minWidth),
    minHeight: rem(theme, part.minHeight),
    ...spacingSx,
    ...wrapSx,
    margin: '0 !important',
    border: '0 !important',
    borderRadius: '0 !important',
    ...lineSx,
    ...typeSx,
    backgroundColor: ground,
    color: theme.palette.text.primary,
  };
}

/** Disabled reads disabled (FUT-3830): the part rules outrank MUI's own `.Mui-disabled`; the chosen part keeps its place. */
function disabledSx(theme: Theme, tone: ToggleGroupTone, line: string): Record<string, unknown> {
  if (tone === 'field') {
    const greyed = fieldDisabledOf(theme.palette);
    return {
      [`${PART}.Mui-disabled`]: { backgroundColor: greyed.ground, color: greyed.ink },
      [`${PART}.Mui-selected.Mui-disabled`]: { backgroundColor: greyed.chosenGround, color: greyed.chosenInk },
      // No brand seam beside a greyed chosen part.
      [`${PART} + ${NEXT}.Mui-selected.Mui-disabled`]: { borderLeft: `${lineOf(line)} !important` },
    };
  }
  const greyed = surfaceDisabledOf(theme.palette);
  return {
    [`${PART}.Mui-disabled`]: { backgroundColor: greyed.ground, color: greyed.ink },
    [`${PART}.Mui-selected.Mui-disabled`]: { backgroundColor: greyed.chosenGround, color: greyed.chosenInk },
  };
}

/** The pointer, the line between parts and the chosen part. */
function seamSx(
  theme: Theme,
  tone: ToggleGroupTone,
  part: SegmentPart,
  fill: Fill,
  paint: { line: string; hover: string },
): Record<string, unknown> {
  const field = tone === 'field';
  return {
    [`${PART}:hover`]: { backgroundColor: paint.hover },
    // The one line between two parts.
    [`${PART} + ${NEXT}`]: { borderLeft: `${lineOf(paint.line)} !important` },
    // Among fields, the line beside the chosen part takes its fill: a hairline across a fill reads as a crack.
    ...(field ? { [`${PART} + ${NEXT}.Mui-selected`]: { borderLeft: `${lineOf(fill.main)} !important` } } : {}),
    [`${PART}.Mui-selected, ${PART}.Mui-selected:hover`]: {
      backgroundColor: fill.main,
      color: fill.contrastText,
      fontWeight: part.chosenWeight,
    },
    ...disabledSx(theme, tone, paint.line),
  };
}

const sxList = (sx: ToggleGroupProps['sx']): unknown[] => (Array.isArray(sx) ? sx : sx === undefined ? [] : [sx]);

/**
 * Busy: no `onChange`, and the group says `aria-busy`. Not busy: no
 * `aria-busy` key at all, so an `aria-busy` the caller set on the group itself
 * survives — `{ 'aria-busy': undefined }`, spread after the caller's props,
 * erased it (FUT-6981: two settings screens lost their busy state).
 */
const busyProps = (busy: boolean, onChange: ToggleGroupProps['onChange']): Pick<ToggleGroupProps, 'onChange' | 'aria-busy'> =>
  busy ? { onChange: undefined, 'aria-busy': true } : { onChange };

type LookKeys =
  | 'look' | 'tone' | 'fullWidth' | 'partMinWidth' | 'partMinHeight' | 'partPaddingX'
  | 'groupHeight' | 'labelSize' | 'labelWeight' | 'busy' | 'sx' | 'frame' | 'iconPosition';

/** The grouped look at a `groupHeight`: that height, the parts centred in it with no margin above or below. */
function groupedHeightSx(theme: Theme, height: number | undefined): Record<string, unknown>[] {
  if (height === undefined) return [];
  return [{
    height: rem(theme, height),
    alignItems: 'center',
    '& .MuiToggleButtonGroup-grouped': { marginTop: 0, marginBottom: 0 },
  }];
}

/**
 * The group props a look decides, split from the rest: its `sx` ahead of the
 * caller's (whose escape hatch still wins), `onChange` (a tap while a save is
 * in flight is ignored, never blocked by `pointer-events`, FUT-3881),
 * `aria-busy`, and MUI's own `fullWidth`, which only the grouped look reads.
 */
export function splitLook<P extends Pick<ToggleGroupProps, LookKeys>>(
  theme: Theme,
  fill: Fill,
  onChange: ToggleGroupProps['onChange'],
  props: P,
): { group: Record<string, unknown>; rest: Omit<P, LookKeys> } {
  const {
    look = 'grouped', tone = 'surface', fullWidth, partMinWidth, partMinHeight, partPaddingX,
    groupHeight, labelSize: _labelSize, labelWeight: _labelWeight, busy, sx, frame, iconPosition: _iconPosition, ...rest
  } = props;
  const grouped = look === 'grouped';
  const lookSx =
    look === 'grouped'
      ? groupedHeightSx(theme, groupHeight)
      : look === 'framed'
        ? [{ ...framedFrameSx(theme, fullWidth ?? true), ...framedFrameVariantSx(theme, frame, partMinWidth) }]
        : [segmentedSx(theme, look, tone, segmentPart(look, tone, leastWidthPx(partMinWidth), partMinHeight, partPaddingX), fill, fullWidth ?? true)];
  const group = {
    ...busyProps(busy === true, onChange),
    'data-look': grouped ? undefined : look,
    fullWidth: grouped ? fullWidth : undefined,
    sx: [...lookSx, ...sxList(sx)] as SxProps<Theme>,
  };
  return { group, rest };
}

