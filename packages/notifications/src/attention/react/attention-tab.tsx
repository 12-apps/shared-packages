/**
 * The folded button's tab: a half disc flush with the screen's edge, halfway
 * down the right one until the reader drags it (`./attention-collapsible`).
 *
 * A press that travels is a drag: the tab follows the pointer as a round
 * bubble, anywhere on the screen. Let go within {@link SNAP_PX} of a side, it
 * goes flush with that side as a half disc again; let go anywhere else, it
 * stays there, a bubble. A press that does not travel is a tap, and opens the
 * button.
 */
import type { JSX } from 'react';

import { growingHalo } from '@12-apps/ui/box-extras';
import { Box } from '@12-apps/ui/layout/Box';
import { Text } from '@12-apps/ui/typography/Text';
import { Draggable, type DraggableDrop, type DraggableLook } from '@12-apps/ui/utility/Draggable';

import type { AttentionPulse, AttentionSeverity } from '../core';

import { spotOfDrop, TAB_REST } from './dock-geometry';
import type { AttentionDockPosition } from './preferences';
import { fillFor, HALO_PACE, roleOf } from './severity-look';

/**
 * The half disc: it reaches into the page half its height. Wide enough to be
 * seen at a glance and to hold two digits — a thinner tab was missed. 40px is
 * the touch floor: at 28px the tab was a sliver a thumb missed.
 */
const HALF_DISC = { width: 40, height: 80 };

/** The tab away from an edge: a round bubble, big enough for two digits and a thumb. */
const BUBBLE = { width: 44, height: 44 };

/** Let go this close to a side, the tab goes flush with it rather than floating. */
const SNAP_PX = 24;

const clampShare = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * Where a drag let the tab go: flush with a side when it was dropped near one,
 * else the bubble's spot, its top-left as a share of the screen less its size.
 * Measured from the bubble's centre, which is what the pointer held.
 */
function tabSpotFor(drop: DraggableDrop): AttentionDockPosition {
  const { side } = spotOfDrop(drop, { margin: 0, span: HALF_DISC.height }, drop.screen);
  const left = drop.left + (drop.width - BUBBLE.width) / 2;
  const top = drop.top + (drop.height - BUBBLE.height) / 2;
  if (left < SNAP_PX || left + BUBBLE.width > drop.screen.width - SNAP_PX) {
    return { side, y: clampShare(top / Math.max(1, drop.screen.height - HALF_DISC.height)) };
  }
  return {
    side,
    y: clampShare(top / Math.max(1, drop.screen.height - BUBBLE.height)),
    x: clampShare(left / Math.max(1, drop.screen.width - BUBBLE.width)),
  };
}

/** The most the tab prints: two digits; past it, "99+" (the label says the number). */
const TAB_MAX = 99;

/** What the tab prints: nothing with nothing waiting, the count, or "99+" past it. */
function tabCount(count: number): string {
  if (count === 0) return '';
  return count > TAB_MAX ? `${TAB_MAX}+` : String(count);
}

export interface AttentionTabProps {
  readonly count: number;
  readonly worst: AttentionSeverity | null;
  /** How the thing the open button would show pulses; `still` when nothing waits. */
  readonly pulse: AttentionPulse;
  readonly label: string;
  readonly zIndex: number;
  /**
   * Where it rests: a side and a height as a share of the screen — halfway
   * down the right edge by default — and, away from an edge, how far across.
   */
  readonly spot?: AttentionDockPosition;
  /** The host's resting inset over its bottom bar, as the dock's own: a spot never sits on that bar. */
  readonly bottom?: number | string;
  /** Where a drag let it go. Without it the tab stays put. */
  readonly onMove?: (spot: AttentionDockPosition) => void;
  readonly onExpand: () => void;
}

type TabShape = Pick<DraggableLook, 'radius' | 'corners'>;

/** Its corners: a bubble's, or the half disc's, round on the side facing the page. */
function cornersOf(side: 'left' | 'right', round: boolean): TabShape {
  if (round) return { radius: BUBBLE.width / 2 };
  const far = HALF_DISC.width;
  return {
    radius: 0,
    corners: side === 'right' ? { topLeft: far, bottomLeft: far } : { topRight: far, bottomRight: far },
  };
}

/** Its size and its shadow, and the count set a little off the edge it is flush with. */
function shapeOf(side: 'left' | 'right', round: boolean, dragging: boolean): DraggableLook {
  const shape = { ...cornersOf(side, round), shadowColor: 'text', p: 0 } as const;
  if (round) return { ...shape, width: 'px(44)', height: 'px(44)', shadow: dragging ? 'lg' : 'md-strong' };
  return {
    ...shape,
    width: 'px(40)',
    height: 'px(80)',
    ...(side === 'right' ? { pl: 0.375, shadow: 'md-left' } : { pr: 0.375, shadow: 'md-right' }),
  };
}

/**
 * Its fill: the worst severity's, or the quiet surface when nothing waits,
 * laid over the page's own paper, so nothing under it shows through. A bare
 * tab is found by its edge, which stops at the screen's edge it is flush with.
 */
function fillOf(worst: AttentionSeverity | null, side: 'left' | 'right', round: boolean): DraggableLook {
  if (worst !== null) return { ...fillFor(worst), ground: 'default', bordered: true, borderWidth: 0 };
  return {
    bg: 'selected',
    ground: 'default',
    bordered: round || ['top', 'bottom', side === 'right' ? 'left' : 'right'],
    borderColor: 'text-secondary',
  };
}

/** The halos it pulses with: from the edge into the page, or from a bubble's centre as the disc's do. */
function TabHalos({
  pulse,
  worst,
  side,
  round,
}: {
  readonly pulse: AttentionPulse;
  readonly worst: AttentionSeverity;
  readonly side: 'left' | 'right';
  readonly round: boolean;
}): JSX.Element | null {
  const pace = HALO_PACE[pulse];
  if (pace === null) return null;
  const { bg, bgStep } = fillFor(worst);
  return (
    <Box
      component="span"
      aria-hidden
      position="absolute"
      inset={0}
      {...cornersOf(side, round)}
      halo={growingHalo(bg, { pace, from: round ? 'center' : side, step: bgStep })}
    />
  );
}

/** The count, in the ink of the fill. */
function TabCount({ count, worst }: { readonly count: number; readonly worst: AttentionSeverity | null }): JSX.Element {
  return (
    <Box component="span" position="relative">
      <Text
        as="span"
        size={count > TAB_MAX ? 'px(10)' : 'px(13)'}
        weight="bold"
        lineHeight={1}
        tracking={-0.04}
        noWrap
        {...(worst === null ? { color: 'secondary' } : { color: roleOf(worst), ink: 'onFillAsTyped' })}
      >
        {tabCount(count)}
      </Text>
    </Box>
  );
}

/**
 * The folded button: flush with an edge, halfway down the right one until the
 * reader drags it — anywhere. A press that travels is a drag and opens nothing.
 */
export function AttentionTab({
  count,
  worst,
  pulse,
  label,
  zIndex,
  spot = TAB_REST,
  bottom = 16,
  onMove,
  onExpand,
}: AttentionTabProps): JSX.Element {
  const { side } = spot;
  const floats = spot.x !== undefined;
  return (
    <Draggable
      dataTestId="attention-tab"
      aria-label={label}
      aria-expanded={false}
      data-severity={worst ?? 'none'}
      data-count={count}
      data-pulse={pulse}
      data-side={side}
      // It floats over the page by design, flush with an edge: an
      // overlay that takes no room (ADR "an overlay takes no room"), which a
      // screen's checks read through this attribute — so it is drawn OPAQUE.
      data-ui-overlay=""
      spot={{ x: spot.x ?? (side === 'left' ? 0 : 1), y: spot.y }}
      size={floats ? BUBBLE : HALF_DISC}
      // Mid-drag it is a whole bubble, not half of one, centred where the pressed shape's centre is.
      draggedSize={BUBBLE}
      foot={bottom}
      zIndex={zIndex}
      onDrop={onMove && ((drop) => onMove(tabSpotFor(drop)))}
      onPress={onExpand}
      look={({ dragging }) => ({
        ...shapeOf(side, floats || dragging, dragging),
        ...fillOf(worst, side, floats || dragging),
        focusRing: { width: 2, color: 'primary', offset: 2 },
        // Away from every edge — resting as a bubble, or carried by a drag — it
        // takes no strip of either side, so a host measuring the edge it covers
        // does not re-pad its page under the reader's finger.
        'data-free': floats || dragging ? '' : undefined,
      })}
    >
      {({ dragging }) => (
        <>
          {worst !== null && <TabHalos pulse={pulse} worst={worst} side={side} round={floats || dragging} />}
          <TabCount count={count} worst={worst} />
        </>
      )}
    </Draggable>
  );
}
