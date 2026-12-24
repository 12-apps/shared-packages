/**
 * The round button: what to do next, how long it has waited, and how hard it
 * asks for the eye.
 *
 *        ╭───────╮
 *       ╱  (🛎)   ╲     a ring = the share of the budget spent
 *      │   7 min   │    (the second lap once late; full once spent)
 *       ╲         ╱
 *        ╰───────╯
 *
 * ## Colour is never the only channel
 *
 * Calm is `success`, late `warning`, spent `warning.dark` — and each state has
 * a SHAPE of its own as well: calm is still or barely pulsing, late pulses,
 * spent pulses twice as fast, shakes, and wears a second outline, so a reader
 * who cannot tell green from amber still tells the three apart. Under
 * `prefers-reduced-motion` nothing moves; the outline and the minutes stay.
 */
import type { JSX, MouseEvent, ReactNode } from 'react';

import { Box } from '@12-apps/ui/mui/Box';
import { alpha, darken, keyframes, type Theme } from '@12-apps/ui/mui/styles';
import { inkOver, solidRole, surfaces, themeContrast } from '@12-apps/ui/tokens';

import { pulseOf, type AttentionEntry, type AttentionPulse, type AttentionSeverity } from '../core';

/**
 * A step darker than late, from the same token: the approved #6B4D06 is the
 * warning amber at 78% over black, where MUI's `warning.dark` goes further.
 */
const spentMix = (amber: string): string => `color-mix(in srgb, ${amber} 78%, black)`;

/**
 * The spent fill and its ink, calculated by the theme (`solidRole`). The step
 * keeps its colour with whichever ink reads on it. It is taken after the theme
 * fitted `warning` to its ink, so it can fall between white and black, where
 * neither reads, or sink into a dark page. There it starts again from the amber
 * as declared, and moves on until both hold.
 */
function spentPair(theme: Theme): { readonly ink: string; readonly fill: string } {
  const { main, contrastText, declared } = theme.palette.warning;
  const heldFrom = (amber: string): { ink: string; fill: string } => {
    const step = darken(amber, 0.22);
    const solid = solidRole(theme, { main: step, contrastText: inkOver([step], contrastText, themeContrast(theme).text) });
    return { ink: solid.contrastText, fill: solid.main };
  };
  const { ink, fill } = heldFrom(main);
  return fill === darken(main, 0.22) ? { ink, fill: spentMix(main) } : heldFrom(declared?.main ?? main);
}

/** The fill a severity wears. */
export function severityFill(theme: Theme, severity: AttentionSeverity): string {
  if (severity === 'calm') return theme.palette.success.main;
  if (severity === 'late') return theme.palette.warning.main;
  return spentPair(theme).fill;
}

/**
 * The ink of a severity on WHITE — the "+N" ball is white in every theme, so
 * its number cannot take the dark theme's light tones (~2.6:1 there). In the
 * dark theme the fill is mixed toward black until it reads on white (≥4.5:1
 * for 14px bold), from the role as declared: a dark theme that holds a higher
 * ratio lightens the role, away from white. The light theme's tones already
 * read and are kept as approved.
 */
export function inkOnWhite(theme: Theme, severity: AttentionSeverity): string {
  const role = theme.palette[severity === 'calm' ? 'success' : 'warning'];
  const dark = theme.palette.mode === 'dark';
  const tone = dark ? (role.declared?.main ?? role.main) : role.main;
  const fill = severity === 'spent' ? spentMix(tone) : tone;
  return dark ? `color-mix(in srgb, ${fill} 65%, black)` : fill;
}

/** The ink on that fill. */
export function severityInk(theme: Theme, severity: AttentionSeverity): string {
  if (severity === 'spent') return spentPair(theme).ink;
  return severity === 'calm' ? theme.palette.success.contrastText : theme.palette.warning.contrastText;
}

const ringOut = keyframes`
  from { transform: scale(1); opacity: 0.55; }
  to { transform: scale(1.9); opacity: 0; }
`;
const ringSoft = keyframes`
  from { transform: scale(1); opacity: 0.3; }
  to { transform: scale(1.4); opacity: 0; }
`;
const shake = keyframes`
  0%, 78%, 100% { transform: rotate(0deg); }
  82% { transform: rotate(-12deg); }
  86% { transform: rotate(12deg); }
  90% { transform: rotate(-8deg); }
  94% { transform: rotate(8deg); }
`;

/** One halo: which animation, how long, and how late it starts. */
export function halos(pulse: AttentionPulse): readonly { readonly animation: string }[] {
  switch (pulse) {
    case 'still':
      return [];
    case 'soft':
      return [{ animation: `${ringSoft} 3s ease-out infinite` }];
    case 'strong':
      return [
        { animation: `${ringOut} 1.8s ease-out infinite` },
        { animation: `${ringOut} 1.8s ease-out 0.9s infinite` },
      ];
    case 'spent':
      return [
        { animation: `${ringOut} 1s ease-out infinite` },
        { animation: `${ringOut} 1s ease-out 0.5s infinite` },
      ];
  }
}

/** The "+N" ball's box: the 40px touch floor, round. */
const OTHERS_PX = 40;

const SIZE = 64;
/** The ring hugs the disc's rim (29 of 32), so the age line at 12px has a chord of about 41px at its foot. */
const RADIUS = 29;

const BUTTON_SX = {
  position: 'relative',
  width: SIZE,
  height: SIZE,
  p: 0,
  border: 0,
  borderRadius: '50%',
  bgcolor: 'transparent',
  cursor: 'pointer',
  flexShrink: 0,
  touchAction: 'none',
  '&:focus-visible': {
    outline: 2,
    outlineStyle: 'solid',
    outlineColor: 'primary.main',
    outlineOffset: 4,
  },
} as const;

export const HALO_SX = {
  position: 'absolute',
  inset: 0,
  borderRadius: '50%',
  pointerEvents: 'none',
  '@media (prefers-reduced-motion: reduce)': { animation: 'none', opacity: 0 },
} as const;

export interface AttentionButtonProps {
  readonly entry: Pick<AttentionEntry, 'severity' | 'progress'>;
  /** The glyph of the item's kind, drawn in the button's ink. */
  readonly icon: ReactNode;
  /** The wait, short: "7 min". */
  readonly waited: string;
  /** The whole thing read aloud. */
  readonly label: string;
  /** Given the button itself, so a host can hang something off it. */
  readonly onOpen: (button: HTMLElement) => void;
  readonly dataTestId?: string;
}

/** The ring: a faint full track, and the share of the lap spent drawn over it. */
function Ring({ progress }: { readonly progress: number }): JSX.Element {
  const arc = Math.max(0.03, Math.min(1, progress)) * 100;
  const centre = SIZE / 2;
  return (
    <Box
      component="svg"
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      sx={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        // A square box over a round button: its corners lie outside the disc, over
        // the page seen through the halo. The tap goes to the round button below.
        pointerEvents: 'none',
      }}
    >
      <circle
        cx={centre}
        cy={centre}
        r={RADIUS}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.32}
        strokeWidth={4}
      />
      <circle
        cx={centre}
        cy={centre}
        r={RADIUS}
        fill="none"
        stroke="currentColor"
        strokeWidth={4}
        pathLength={100}
        strokeDasharray={`${arc} 100`}
        strokeLinecap="round"
        transform={`rotate(-90 ${centre} ${centre})`}
      />
    </Box>
  );
}

const CENTRE_SX = {
  position: 'relative',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '1px',
  lineHeight: 1,
} as const;

/** The disc itself: the fill, the ring, the glyph and the minutes — and, once spent, the shake and the outline. */
function Face({
  severity,
  progress,
  spent,
  icon,
  waited,
}: {
  readonly severity: AttentionSeverity;
  readonly progress: number;
  readonly spent: boolean;
  readonly icon: ReactNode;
  readonly waited: string;
}): JSX.Element {
  return (
    <Box
      component="span"
      aria-hidden
      data-outline={spent ? 'double' : 'none'}
      sx={{
        position: 'absolute',
        inset: 0,
        borderRadius: '50%',
        // No fill of its own: the button under it draws the disc (and is what a screen's checks read as opaque).
        color: (theme: Theme) => severityInk(theme, severity),
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        // Flat on the page (owner, 2026-10-04): no drop shadow under the disc.
        // Once spent it keeps the double outline, its own signal.
        boxShadow: (theme: Theme) =>
          spent ? `0 0 0 3px ${surfaces(theme).raised}, 0 0 0 7px ${severityFill(theme, severity)}` : 'none',
        animation: spent ? `${shake} 2.2s ease-in-out infinite` : 'none',
        '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
      }}
    >
      <Ring progress={progress} />
      <Box component="span" sx={CENTRE_SX}>
        <Box component="span" sx={{ display: 'flex', '& svg': { width: 22, height: 22 } }}>
          {icon}
        </Box>
        <Box component="strong" sx={{ fontSize: 12, whiteSpace: 'nowrap' }}>
          {waited}
        </Box>
      </Box>
    </Box>
  );
}

export function AttentionButton({
  entry,
  icon,
  waited,
  label,
  onOpen,
  dataTestId = 'attention-button',
}: AttentionButtonProps): JSX.Element {
  const pulse = pulseOf(entry);
  return (
    <Box
      component="button"
      type="button"
      aria-haspopup="dialog"
      aria-label={label}
      onClick={(event: MouseEvent<HTMLElement>) => onOpen(event.currentTarget)}
      data-testid={dataTestId}
      data-severity={entry.severity}
      data-pulse={pulse}
      // An overlay that takes no room (ADR 0121): it floats over the page and covers it only with its
      // opaque disc, which the button's own fill draws, so a screen's checks read it as one.
      data-ui-overlay=""
      sx={{ ...BUTTON_SX, bgcolor: (theme: Theme) => severityFill(theme, entry.severity) }}
    >
      {halos(pulse).map((halo, index) => (
        <Box
          key={index}
          component="span"
          aria-hidden
          sx={{
            ...HALO_SX,
            bgcolor: (theme: Theme) => severityFill(theme, entry.severity),
            animation: halo.animation,
          }}
        />
      ))}
      <Face
        severity={entry.severity}
        progress={entry.progress}
        spent={pulse === 'spent'}
        icon={icon}
        waited={waited}
      />
    </Box>
  );
}

export interface AttentionOthersButtonProps {
  readonly count: number;
  /** The most severe of the rest — the ink of the number. */
  readonly severity: AttentionSeverity;
  readonly label: string;
  readonly expanded: boolean;
  readonly onClick: (anchor: HTMLElement) => void;
  readonly dataTestId?: string;
}

/**
 * "+N": how many more are waiting. Quiet on purpose — white, with the number
 * in the colour of the worst of them — so it never competes with the button.
 */
export function AttentionOthersButton({
  count,
  severity,
  label,
  expanded,
  onClick,
  dataTestId = 'attention-others',
}: AttentionOthersButtonProps): JSX.Element {
  return (
    <Box
      component="button"
      type="button"
      aria-haspopup="dialog"
      aria-expanded={expanded}
      aria-label={label}
      data-testid={dataTestId}
      data-severity={severity}
      // An opaque overlay (ADR 0121): the white ball covers the page and takes no room.
      data-ui-overlay=""
      onClick={(event: MouseEvent<HTMLElement>) => onClick(event.currentTarget)}
      sx={{
        position: 'relative',
        zIndex: 1,
        // The 40px touch floor: "+1" to "+99" fit with room.
        minWidth: OTHERS_PX,
        height: OTHERS_PX,
        px: 1,
        boxSizing: 'border-box',
        borderRadius: `${OTHERS_PX / 2}px`,
        // White, whatever the page's paper: the ball must stand off any ground.
        bgcolor: 'common.white',
        color: (theme: Theme) => inkOnWhite(theme, severity),
        border: '1.5px solid currentColor',
        boxShadow: (theme: Theme) => `0 2px 6px ${alpha(theme.palette.text.primary, 0.18)}`,
        font: 'inherit',
        fontSize: 12,
        fontWeight: 700,
        cursor: 'pointer',
        '&:focus-visible': {
          outline: 2,
          outlineStyle: 'solid',
          outlineColor: 'primary.main',
          outlineOffset: 2,
        },
      }}
    >
      +{count}
    </Box>
  );
}
