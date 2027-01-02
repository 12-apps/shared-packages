/**
 * Where the button sits — and the reader can move it.
 *
 * Fixed to the screen's foot, on the right, until the reader DRAGS it: then it
 * snaps to the nearer side, as a phone's floating bubbles do, at the height it
 * was let go, and the device remembers the spot (`./preferences.ts`).
 *
 * The drag is `Draggable`'s. A press that travels under six pixels (4dp on a
 * device) is a tap and reaches the button untouched; anything further is a
 * drag, and the click that follows it is swallowed, so moving the button never
 * opens what it points at.
 *
 * `bottom` is a length the host owns — usually its own inset over a bottom
 * bar — so the resting spot clears whatever the host docks at the foot.
 *
 * `rest` is where it sits before the reader ever moves it: the right corner,
 * the CENTRE of the foot, or a spot on a side's edge given as a position (the
 * same `{ side, y }` a drag stores) — for a host whose own controls live in
 * the foot. A drag still snaps it to the nearer side; the rest is only the start.
 */
import { useCallback, type ComponentRef, type JSX, type ReactNode } from 'react';

import { Draggable, type DraggableSpot } from '@12-apps/ui/utility/Draggable';

import { EDGE_GAP_PX, RESTING_SPAN_PX, spotOfDrop, type AttentionDockRest } from './dock-geometry';
import type { AttentionDockPosition } from './preferences';
import { useClearOfControls } from './use-clear-of-controls';

export type { AttentionDockRest } from './dock-geometry';

/** The dock as it is mounted: its element on the web, its view on a device. */
export type DockNode = ComponentRef<typeof Draggable>;

export interface AttentionDockProps {
  readonly position: AttentionDockPosition | null;
  readonly onMove: (position: AttentionDockPosition) => void;
  /** The resting spot's distance from the screen's foot: a number of px (dp on a device) or, on the web, a CSS length. */
  readonly bottom?: number | string;
  readonly zIndex?: number;
  /** Where it rests until the reader moves it — the right corner by default. */
  readonly rest?: AttentionDockRest;
  /**
   * Given, the dock moves itself once as it mounts when its parts would cover a control of the page, and reports
   * where (a spot for this opening only). Left out, it stays where it is put.
   */
  readonly onClear?: (position: AttentionDockPosition) => void;
  /** Told the mounted dock, and null once it is gone: what a list hangs off. */
  readonly dockRef?: (dock: DockNode | null) => void;
  /** Laid out from the inner edge outwards: give them in reading order, the button last. */
  readonly children: ReactNode;
}

/** The round button the dock is placed by: its sums are the button's, whatever else the dock holds. */
const BUTTON = { width: RESTING_SPAN_PX - EDGE_GAP_PX, height: RESTING_SPAN_PX - EDGE_GAP_PX };

/** The least room between the dock and the screen's edges, and what a kept height is counted from. */
const MARGIN = EDGE_GAP_PX / 2;

/**
 * Its distance from the side it rests on: 12px on a phone, 24px from `sm` up,
 * the approved boards' own pads, the screen's edge being closer on a phone.
 */
const SIDE_GAP = { xs: 12, sm: 24 };

/** The position it is at: the reader's, or else a host's resting spot when that is one. */
function spotOf(position: AttentionDockPosition | null, rest: AttentionDockRest): AttentionDockPosition | null {
  return position ?? (typeof rest === 'object' ? rest : null);
}

/** The side it names in `data-side`: `center` while it rests at the foot's centre, so a host can tell. */
function namedSide(position: AttentionDockPosition | null, rest: AttentionDockRest): string {
  if (position === null && rest === 'center') return 'center';
  return spotOf(position, rest)?.side ?? 'right';
}

/** Where it is drawn: on the foot until it is moved, or at its height on a side's edge. */
function placeOf(position: AttentionDockPosition | null, rest: AttentionDockRest): DraggableSpot {
  const spot = spotOf(position, rest);
  if (spot === null) return { x: rest === 'center' ? 'center' : 1 };
  return { x: spot.side === 'left' ? 0 : 1, y: spot.y };
}

export function AttentionDock({
  position,
  onMove,
  bottom = 16,
  zIndex = 1200,
  rest = 'right',
  onClear,
  dockRef,
  children,
}: AttentionDockProps): JSX.Element {
  const side = spotOf(position, rest)?.side ?? 'right';
  const clear = useClearOfControls(side, onClear);
  const box = useCallback(
    (dock: DockNode | null): void => {
      clear(dock);
      dockRef?.(dock);
    },
    [clear, dockRef],
  );
  return (
    <Draggable
      ref={box}
      dataTestId="attention-dock"
      data-side={namedSide(position, rest)}
      spot={placeOf(position, rest)}
      size={BUTTON}
      margin={MARGIN}
      sideGap={SIDE_GAP}
      foot={bottom}
      zIndex={zIndex}
      // The small things sit on the INNER side, so nothing hangs off the screen.
      direction={side === 'left' ? 'row-reverse' : 'row'}
      gap={12}
      lifted
      // The box between and around its drawn parts takes no tap (ADR 0121: an overlay covers only with its
      // opaque parts): a press lands on a button or the note, and drags the dock from there.
      pressThrough
      onDrop={(drop) => onMove(spotOfDrop(drop, { margin: MARGIN, span: RESTING_SPAN_PX }, drop.screen))}
    >
      {children}
    </Draggable>
  );
}
