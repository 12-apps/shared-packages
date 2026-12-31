'use client';

import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import Box from '@mui/material/Box/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import React from 'react';

import {
  readableStatusInk,
  type SettingsNavStatus,
  type StatusTone,
  type SettingsStatusMarkerBaseProps,
  type SettingsStatusWordBaseProps,
} from './SettingsLayout.base';
import {
  SELECTED_ROW_OPACITY,
  STATUS_LOCK_SIZE,
  STATUS_MARK_SIZES,
  STATUS_RING_WIDTH,
  STATUS_WORD,
} from './SettingsLayout.metrics';
import { SR_ONLY_SX, STATUS_COLOR } from './SettingsLayout.styles';
import { blend } from '../../../tokens/color';
import { rem, sxRem } from '../../../tokens/relative';
import { softSignal } from '../../../tokens/surfaces';

export { visibleStatusWord } from './SettingsLayout.base';
export { STATUS_WORD_MIN_CONTRAST } from './SettingsLayout.metrics';

export type SettingsStatusMarkerProps = SettingsStatusMarkerBaseProps;

/**
 * Each situation's mark, by SHAPE as well as colour.
 *
 * - `ok`, `off` — a filled 8px dot (green, grey).
 * - `new` — a hollow ring in the primary colour. Never opened is not a fault:
 *   it was a red dot until a rail of ten unvisited sections read as ten
 *   failures, and drowned the one row that did need action.
 * - `attention` — a filled 10px dot in `warning.main`, larger than the others,
 *   and drawn beside its visible word ({@link SettingsStatusWord}).
 * - `down` — the same 10px dot in `error.main`, beside its own word: something
 *   stopped working. The word, not the red, is what tells it from `attention`.
 *
 * A ring, a small dot and a larger dot stay apart for a reader who cannot tell
 * the colours apart, which is what "colour is never the only signal" asks.
 */
function markShape(status: Exclude<SettingsNavStatus, 'locked'>): Record<string, unknown> {
  if (status === 'new') {
    return {
      width: sxRem(STATUS_MARK_SIZES.new),
      height: sxRem(STATUS_MARK_SIZES.new),
      boxSizing: 'border-box',
      borderStyle: 'solid',
      borderWidth: sxRem(STATUS_RING_WIDTH),
      borderColor: STATUS_COLOR.new,
      bgcolor: 'transparent',
    };
  }
  const size = STATUS_MARK_SIZES[status];
  return { width: sxRem(size), height: sxRem(size), bgcolor: STATUS_COLOR[status] };
}

/**
 * The surfaces the word can sit on: the panel, its own chip's soft fill (warning
 * for `attention`, error for `down`), and the selected row's primary wash, each
 * as one opaque colour.
 */
export function statusWordSurfaces(theme: Theme, tone: StatusTone = 'warning'): string[] {
  const paper = theme.palette.background.paper;
  return [paper, softSignal(theme, tone), blend(paper, theme.palette.primary.main, SELECTED_ROW_OPACITY)];
}

/** The word's ink on this theme and tone: {@link readableStatusInk} over the surfaces above. */
export function statusWordColor(theme: Theme, tone: StatusTone = 'warning'): string {
  return readableStatusInk(theme.palette, () => statusWordSurfaces(theme, tone), theme.palette[tone]);
}

/**
 * The situation marker beside a settings entry: a dot, a ring, or a padlock
 * when the plan does not include the section.
 *
 * The label is rendered as visually-hidden text INSIDE the marker rather than as
 * an `aria-label` on it, so it lands in the accessible name of the row that
 * contains it. A row reading "Endereço, ligado" is one utterance; a decorative
 * dot with a title attribute beside it is two, and the second one is skipped.
 *
 * Colour alone never says which state this is — that is the whole reason
 * `label` exists, and why a marker without one is a marker with no meaning
 * attached.
 */
export function SettingsStatusMarker({
  status,
  label,
  testId,
}: SettingsStatusMarkerProps): React.JSX.Element {
  const hidden = label ? <Box component="span" sx={SR_ONLY_SX}>{label}</Box> : null;

  if (status === 'locked') {
    return (
      <Box
        component="span"
        data-testid={testId}
        data-status={status}
        sx={{ display: 'inline-flex', alignItems: 'center', color: 'text.disabled' }}
      >
        <LockOutlinedIcon sx={{ fontSize: sxRem(STATUS_LOCK_SIZE) }} />
        {hidden}
      </Box>
    );
  }

  return (
    <Box
      component="span"
      data-testid={testId}
      data-status={status}
      sx={{ display: 'inline-flex', alignItems: 'center' }}
    >
      <Box
        component="span"
        data-status-mark=""
        sx={{ borderRadius: '50%', flex: '0 0 auto', ...markShape(status) }}
      />
      {hidden}
    </Box>
  );
}

SettingsStatusMarker.displayName = 'SettingsStatusMarker';

export type SettingsStatusWordProps = SettingsStatusWordBaseProps;

/**
 * The short visible word an `attention` or a `down` marker carries — "Pending",
 * "Stopped" — inked in its tone.
 *
 * Hidden from assistive technology: the marker's own visually-hidden label
 * already says it (and says it in full), so a reader hears it once, not twice.
 * The middle dot is CSS, not text, for the same reason.
 */
export function SettingsStatusWord({
  text,
  testId,
  separated = false,
  tone = 'warning',
}: SettingsStatusWordProps): React.JSX.Element {
  return (
    <Box
      component="span"
      aria-hidden="true"
      data-testid={testId}
      sx={(theme) => ({
        flex: '0 0 auto',
        whiteSpace: 'nowrap',
        fontSize: rem(theme, STATUS_WORD.fontSize),
        fontWeight: STATUS_WORD.weight,
        color: statusWordColor(theme, tone),
        ...(separated ? { '&::before': { content: `"${STATUS_WORD.separator}"`, marginInlineEnd: rem(theme, STATUS_WORD.separatorGap) } } : null),
      })}
    >
      {text}
    </Box>
  );
}

SettingsStatusWord.displayName = 'SettingsStatusWord';
