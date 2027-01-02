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
 * Calm is `success`, late `warning`, spent a darker `warning` — and each state
 * has a SHAPE of its own as well: calm is still or barely pulsing, late pulses,
 * spent pulses twice as fast, shakes, and wears a second outline, so a reader
 * who cannot tell green from amber still tells the three apart. For a reader
 * who asked for less motion nothing moves; the outline and the minutes stay.
 */
import type { ComponentProps, JSX, ReactNode } from 'react';

import { growingHalo } from '@12-apps/ui/box-extras';
import { AnimatedIcon } from '@12-apps/ui/utility/AnimatedIcon';
import { GlyphIcon } from '@12-apps/ui/icons/GlyphIcon';
import { InkedIcon } from '@12-apps/ui/icons';
import { Box } from '@12-apps/ui/layout/Box';
import { BoxButton } from '@12-apps/ui/layout/BoxButton';
import { Text } from '@12-apps/ui/typography/Text';

import { pulseOf, type AttentionEntry, type AttentionPulse, type AttentionSeverity } from '../core';

import { fillFor, HALO_PACE, onWhiteFor, roleOf } from './severity-look';

export { inkOnWhite, severityFill, severityInk } from './severity-colours';

type SeverityRole = ReturnType<typeof roleOf>;

/** The element a press hands over: the `<button>` on the web, the pressed view on a device. */
type Pressed = Parameters<NonNullable<ComponentProps<typeof BoxButton>['onClick']>>[0]['currentTarget'];

export interface AttentionButtonProps {
  readonly entry: Pick<AttentionEntry, 'severity' | 'progress'>;
  /** The glyph of the item's kind, drawn in the button's ink. */
  readonly icon: ReactNode;
  /** The wait, short: "7 min". */
  readonly waited: string;
  /** The whole thing read aloud. */
  readonly label: string;
  /** Given the button itself, so a host can hang something off it. */
  readonly onOpen: (button: Pressed) => void;
  readonly dataTestId?: string;
}

/**
 * The ring: a faint full track, and the share of the lap spent drawn over it.
 * It hugs the disc's rim (29 of 32), so the age line at 12px has a chord of
 * about 41px at its foot.
 */
function Ring({ progress, role }: { readonly progress: number; readonly role: SeverityRole }): JSX.Element {
  const share = Math.max(0.03, Math.min(1, progress));
  return (
    <GlyphIcon
      glyph={{ name: 'Ring', box: 64, paths: [], strokeWidth: 4, circles: [{ r: 29, strength: 0.32 }, { r: 29, share }] }}
      size="px(64)"
      color={role}
      ink="onFill"
    />
  );
}

/** The disc's halos, growing out from under it, and none for one that stays still. */
function Halos({ pulse, severity }: { readonly pulse: AttentionPulse; readonly severity: AttentionSeverity }): JSX.Element | null {
  const pace = HALO_PACE[pulse];
  if (pace === null) return null;
  const { bg, bgStep } = fillFor(severity);
  return <Box component="span" aria-hidden position="absolute" inset={0} radius="50%" halo={growingHalo(bg, { pace, from: 'center', step: bgStep })} />;
}

/** The second outline of a spent one: a band of its fill off the disc, past a gap in the page's raised surface. */
function DoubleOutline({ severity }: { readonly severity: AttentionSeverity }): JSX.Element {
  const fill = fillFor(severity);
  return (
    <>
      <Box component="span" aria-hidden position="absolute" inset={-7} radius="50%" {...fill} />
      <Box component="span" aria-hidden position="absolute" inset={-3} radius="50%" bg="raised" />
      <Box component="span" aria-hidden position="absolute" inset={0} radius="50%" {...fill} />
    </>
  );
}

/** The glyph over the minutes. */
function Centre({ icon, waited, role }: { readonly icon: ReactNode; readonly waited: string; readonly role: SeverityRole }): JSX.Element {
  return (
    <Box component="span" direction="column" align="center" gap={0.125}>
      <InkedIcon color={role} ink="onFill" size="px(22)">
        {icon}
      </InkedIcon>
      <Text as="strong" size="px(12)" weight="bold" lineHeight={1} tracking={0} noWrap color={role} ink="onFillAsTyped">
        {waited}
      </Text>
    </Box>
  );
}

/** What is drawn on the disc: the ring, the glyph and the minutes, which shake once spent. */
function Face({
  role,
  progress,
  spent,
  icon,
  waited,
}: {
  readonly role: SeverityRole;
  readonly progress: number;
  readonly spent: boolean;
  readonly icon: ReactNode;
  readonly waited: string;
}): JSX.Element {
  const centre = <Centre icon={icon} waited={waited} role={role} />;
  return (
    // No fill of its own: the button under it draws the disc (and is what a screen's checks read as opaque).
    // Flat on the page (owner, 2026-10-04): no drop shadow under the disc.
    <Box component="span" aria-hidden data-outline={spent ? 'double' : 'none'} position="absolute" inset={0} direction="row" shadow="none">
      <Ring progress={progress} role={role} />
      <Box component="span" position="absolute" inset={0} direction="row" align="center" justify="center">
        {spent ? (
          <AnimatedIcon variant="ringing" size="content" duration={2.2}>
            {centre}
          </AnimatedIcon>
        ) : (
          centre
        )}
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
  const role = roleOf(entry.severity);
  const spent = pulse === 'spent';
  return (
    <BoxButton
      type="button"
      aria-haspopup="dialog"
      aria-label={label}
      onClick={(event) => onOpen(event.currentTarget)}
      dataTestId={dataTestId}
      data-severity={entry.severity}
      data-pulse={pulse}
      // An overlay that takes no room (ADR 0121): it floats over the page and covers it only with its
      // opaque disc, which the button's own fill draws, so a screen's checks read it as one.
      data-ui-overlay=""
      position="relative"
      width="px(64)"
      height="px(64)"
      shrink={0}
      p={0}
      radius="50%"
      {...fillFor(entry.severity)}
      bordered
      borderWidth={0}
      cursor="pointer"
      focusRing={{ width: 2, color: 'primary', offset: 4 }}
    >
      <Halos pulse={pulse} severity={entry.severity} />
      {spent && <DoubleOutline severity={entry.severity} />}
      <Face role={role} progress={entry.progress} spent={spent} icon={icon} waited={waited} />
    </BoxButton>
  );
}

export interface AttentionOthersButtonProps {
  readonly count: number;
  /** The most severe of the rest — the ink of the number. */
  readonly severity: AttentionSeverity;
  readonly label: string;
  readonly expanded: boolean;
  readonly onClick: (anchor: Pressed) => void;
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
  const role = roleOf(severity);
  return (
    <BoxButton
      type="button"
      aria-haspopup="dialog"
      aria-expanded={expanded}
      aria-label={label}
      dataTestId={dataTestId}
      data-severity={severity}
      // An opaque overlay (ADR 0121): the white ball covers the page and takes no room.
      data-ui-overlay=""
      onClick={(event) => onClick(event.currentTarget)}
      position="relative"
      zIndex={1}
      // The 40px touch floor: "+1" to "+99" fit with room.
      minWidth="px(40)"
      height="px(40)"
      px={1}
      py={0}
      align="center"
      justify="center"
      radius={20}
      // White, whatever the page's paper: the ball must stand off any ground.
      bg="white"
      bordered
      borderWidth={1.5}
      borderColor={role}
      borderStep={onWhiteFor(severity)}
      shadow="md-tight"
      shadowColor="text"
      cursor="pointer"
      focusRing={{ width: 2, color: 'primary', offset: 2 }}
      // The size is the ball's, so a host that sets its own on the ball has the number follow.
      text={{ size: 'px(12)' }}
    >
      <Text weight="bold" lineHeight={1.5} color={role} ink={onWhiteFor(severity)}>
        +{count}
      </Text>
    </BoxButton>
  );
}
