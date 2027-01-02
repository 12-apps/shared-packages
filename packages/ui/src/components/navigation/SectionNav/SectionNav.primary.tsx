import Typography from '@mui/material/Typography/index.js';
import { useTheme, type SxProps, type Theme } from '@mui/material/styles/index.js';
import type { ReactNode } from 'react';

import { rem } from '../../../tokens/scales';

import {
  FOCUS_RING_WIDTH,
  LABEL_GAP_UNITS,
  LABEL_LINE_HEIGHT,
  LABEL_WEIGHT,
  NOT_LIVE_ICON_OPACITY,
  RAISED_ELEVATION,
  RAISED_SIDE_UNITS,
  sectionNavBarMetrics,
} from './SectionNav.metrics';
import { raisedCaption, raisedPaint } from './SectionNav.paint';
import { Box, CONTROL_RESET, isDimmed, NOT_LIVE, SlotIcon } from './SectionNav.parts';

export interface RaisedActionButtonProps {
  /**
   * The button's accessible name. Drawn under the button only when
   * `captioned`; the caption is hidden from assistive tech, so the name is
   * read once either way.
   */
  label: string;
  icon: ReactNode;
  onClick: () => void;
  /**
   * Whether what the button opens is open. Omit for a button that opens
   * nothing (a plain action): it then carries no `aria-expanded` and its icon
   * never turns.
   */
  open?: boolean;
  /** The name it takes while `open` — the same control closes what it opened. REQUIRED with `open`. */
  closeLabel?: string;
  /**
   * Draw `label` under the button. A bar of VERBS names the act it is for; a
   * bar of places can leave its one action to the icon.
   */
  captioned?: boolean;
  /**
   * A size down — 40px rather than 52, lifted less — for a compact bar. It
   * draws no caption: a compact bar is icons only, and the name stays the
   * button's `aria-label`.
   */
  compact?: boolean;
  /** Dimmed and not operable: a native `disabled` button. */
  disabled?: boolean;
  /**
   * Drawn like `disabled` and reported `aria-disabled`, but still focusable
   * and clickable: the host answers the tap with why the act cannot be done.
   */
  dimmed?: boolean;
  /**
   * A write it started is in flight: a spinner replaces the icon, it reports
   * `aria-busy` and `aria-disabled`, and a tap is ignored. It stays focusable,
   * so the keyboard does not lose its place while the write answers.
   */
  loading?: boolean;
  dataTestId?: string;
}

/**
 * The raised round button in the middle of a bottom bar — the one control in
 * the row that is an ACTION rather than a place.
 *
 * Lifted half out of the bar so it reads as different in kind from the tabs
 * beside it. Uncaptioned it costs the row less width than a tab: that width is
 * what lets a bar keep four labelled tabs AND this button at 320px. A bar of
 * verbs captions it, naming the act under the button.
 *
 * `SectionNav` draws it for its `primary` menu. It is exported on its own for
 * a bar the host already draws — drop it between two tabs, in a flex row.
 */
export function RaisedActionButton({
  label,
  icon,
  onClick,
  open,
  closeLabel,
  captioned = false,
  compact = false,
  disabled = false,
  dimmed = false,
  loading = false,
  dataTestId = 'raised-action',
}: RaisedActionButtonProps): React.JSX.Element {
  const theme = useTheme();
  const expanded = open === true;
  const inert = disabled || dimmed || loading;
  const state = raisedState({ onClick, disabled, dimmed, loading });
  return (
    <Box
      sx={{
        // Never squeezed by a host's row; a bar short of room for a count lets it shrink (`countRoomSx`).
        flex: 'none',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        px: RAISED_SIDE_UNITS,
      }}
    >
      <Box
        component="button"
        type="button"
        {...state}
        {...raisedNames({ label, closeLabel, expanded, compact })}
        aria-expanded={open}
        data-testid={dataTestId}
        sx={raisedSx(theme, expanded, compact)}
      >
        <SlotIcon icon={icon} loading={loading} />
      </Box>
      <RaisedCaption shown={captioned && !compact} label={label} inert={inert} dimmed={isDimmed(state, loading)} />
    </Box>
  );
}

/**
 * The button's name — `closeLabel` while what it opened is open — and, on a
 * compact bar where no word is drawn, the label as its tooltip.
 */
function raisedNames({
  label,
  closeLabel,
  expanded,
  compact,
}: {
  label: string;
  closeLabel: string | undefined;
  expanded: boolean;
  compact: boolean;
}): { 'aria-label': string; title: string | undefined } {
  return { 'aria-label': expanded && closeLabel ? closeLabel : label, title: compact ? label : undefined };
}

/**
 * The button's operability. Only `disabled` is native: an in-flight button
 * keeps its focus, reports `aria-busy` and `aria-disabled`, and drops the
 * click; a dimmed one reports `aria-disabled` and KEEPS the click.
 */
function raisedState({
  onClick,
  disabled,
  dimmed,
  loading,
}: {
  onClick: () => void;
  disabled: boolean;
  dimmed: boolean;
  loading: boolean;
}): Record<string, unknown> {
  const busy = loading && !disabled;
  return {
    onClick: busy ? undefined : onClick,
    disabled,
    'aria-disabled': busy || (dimmed && !disabled) ? 'true' : undefined,
    'aria-busy': loading || undefined,
  };
}

/**
 * The label under a captioned button — none on a compact bar. Hidden from assistive tech: the button
 * already carries the same words as its name, and reading them twice is noise.
 * A `dimmed` button still answers a tap, so its words hold the theme's contrast on what lies around it.
 */
function RaisedCaption({
  shown,
  label,
  inert,
  dimmed,
}: {
  shown: boolean;
  label: string;
  inert: boolean;
  dimmed: boolean;
}): React.JSX.Element | null {
  const theme = useTheme();
  if (!shown) return null;
  return (
    <Typography
      component="span"
      variant="caption"
      aria-hidden
      data-slot-label=""
      sx={{
        lineHeight: LABEL_LINE_HEIGHT,
        mt: LABEL_GAP_UNITS,
        maxWidth: '100%',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        color: raisedCaption(theme, { inert, dimmed }),
        // A live caption keeps the theme's weight (400 in most), so there the icon is the cue.
        ...(inert ? { fontWeight: LABEL_WEIGHT.notLive } : {}),
      }}
    >
      {label}
    </Typography>
  );
}

/**
 * How far the round button stands out of the bar's top edge, in design px — what
 * the bar's sheets must clear so the button never draws over one (FUT-3399).
 * The compact bar's smaller button stands out less.
 */
export const RAISED_LIFT = sectionNavBarMetrics(false).raisedLift;
export const RAISED_LIFT_COMPACT = sectionNavBarMetrics(true).raisedLift;

/** The lift of the round button on a bar of this form. */
export function raisedLift(compact: boolean): number {
  return sectionNavBarMetrics(compact).raisedLift;
}

/** The round button: lifted half out of the bar, its icon turning while what it opened is open. */
function raisedSx(theme: Theme, expanded: boolean, compact: boolean): SxProps<Theme> {
  const { raisedSize, raisedIconSize } = sectionNavBarMetrics(compact);
  const size = rem(theme, raisedSize);
  const { fill, ink, edge, ring } = raisedPaint(theme);
  return {
    ...CONTROL_RESET,
    // The ring OUTSIDE the button: the shared ring sits inside the box, in the
    // primary colour, where this button's own fill swallowed it whole.
    '&:focus-visible': { outline: `${rem(theme, FOCUS_RING_WIDTH)} solid ${ring}`, outlineOffset: rem(theme, FOCUS_RING_WIDTH) },
    // Its padding inside its size: a page's reset can hand it another box, and a wider one is an oval.
    boxSizing: 'border-box',
    width: size,
    height: size,
    // Lifted half out of the bar: the one control that is not a place.
    marginTop: rem(theme, -raisedLift(compact)),
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    bgcolor: fill,
    color: ink,
    // In its own word where the two are one colour, so it goes with the ink a screen writes.
    ...(edge ? { border: `1px solid ${edge === ink ? 'currentColor' : edge}` } : {}),
    boxShadow: theme.shadows[RAISED_ELEVATION],
    [NOT_LIVE]: {
      cursor: 'default',
      bgcolor: 'action.disabledBackground',
      color: 'text.disabled',
      border: 0,
      boxShadow: 'none',
      // Its icon is fainter too: its ink alone may sit a hair from a live one's.
      '& svg': { opacity: NOT_LIVE_ICON_OPACITY },
    },
    '& svg': {
      fontSize: rem(theme, raisedIconSize),
      transition: theme.transitions.create('transform', { duration: theme.transitions.duration.shorter }),
      transform: expanded ? 'rotate(45deg)' : 'none',
    },
    '@media (prefers-reduced-motion: reduce)': { '& svg': { transition: 'none' } },
  } as SxProps<Theme>;
}
