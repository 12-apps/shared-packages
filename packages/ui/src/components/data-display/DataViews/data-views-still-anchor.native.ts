/**
 * A popover that holds STILL while it is open, on the native renderer
 * (FUT-4144; the web's is `data-views-still-anchor.ts`).
 *
 * The native `Popover` re-measures its anchor after every render, so anchored
 * to the trigger itself it would follow it: a filter applied from inside the
 * panel grows the toolbar a "Limpar" and a badge, the trigger moves, and the
 * panel would jump under the finger. Here the trigger is measured once, when
 * the panel opens, and the popover hangs from that frozen box; it is measured
 * again only when the window itself changes size (a rotation), the one move a
 * reader expects. A trigger gone while the panel is open answers no box: the
 * frozen one is kept rather than send the panel to the corner.
 */
import * as React from 'react';
import { useWindowDimensions } from 'react-native';

import type { MeasurableNode } from '../../../platform/use-anchored-panel.native';

/** A box in window coordinates, as `measureInWindow` reports it. */
export interface StillBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A frozen anchor: a node that always answers the box it was given. */
export const stillNodeOf = (box: StillBox): MeasurableNode => ({
  measureInWindow: (done) => done(box.x, box.y, box.width, box.height),
});

const isNoBox = (box: StillBox): boolean => box.width === 0 && box.height === 0;

/** Read a node's box once; nothing when the node cannot be measured or answers no box. */
function measure(node: MeasurableNode, keep: (box: StillBox) => void): void {
  node.measureInWindow?.((x, y, width, height) => {
    const box = { x, y, width, height };
    if (!isNoBox(box)) keep(box);
  });
}

/** Spread `popoverProps` onto the native `Popover`; `open` with the trigger's node. */
export function useStillAnchor(): {
  anchor: MeasurableNode | null;
  open: (node: MeasurableNode) => void;
  close: () => void;
  popoverProps: {
    open: boolean;
    anchorEl: MeasurableNode | null;
    anchorOrigin: { vertical: 'bottom'; horizontal: 'left' };
  };
} {
  const [anchor, setAnchor] = React.useState<MeasurableNode | null>(null);
  const [still, setStill] = React.useState<MeasurableNode | null>(null);
  const { width, height } = useWindowDimensions();
  const keep = React.useCallback((box: StillBox) => setStill(stillNodeOf(box)), []);

  // Only the window's own size moves the panel. The first run, at the open,
  // is the open's own measure again, which answers the same box.
  React.useEffect(() => {
    if (anchor) measure(anchor, keep);
  }, [anchor, width, height, keep]);

  return {
    anchor,
    open: (node) => {
      measure(node, keep);
      setAnchor(node);
    },
    close: () => {
      setAnchor(null);
      setStill(null);
    },
    popoverProps: {
      open: anchor !== null,
      anchorEl: anchor ? still : null,
      anchorOrigin: { vertical: 'bottom', horizontal: 'left' },
    },
  };
}
