import Box from '@mui/material/Box/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import * as React from 'react';
import { createPortal } from 'react-dom';

import { useStaysAnnounced } from './stays-announced';
import { TOAST_LAYER_EDGE_GAP } from './ToastLayer.metrics';
import type {
  ToastFrameProps,
  ToastLaneProps,
  ToastLayerEdge,
  ToastLayerOffset,
  ToastLayerProps,
  ToastSlotContentProps,
  ToastSlotProps,
} from './ToastLayer.types';
import { outsideWords } from '../../../platform/words-around';
import { stackedOverlayZIndex } from '../../../tokens/layers';
import { rem, sxRem } from '../../../tokens/relative';

/** How far from the top or the bottom of the window: its safe area, `past` (a bar over it, when there is one) and the edge gap. */
const fromEdge = (edge: ToastLayerEdge, past = '') => (theme: Theme): string =>
  `calc(env(safe-area-inset-${edge}, 0px) + ${past}${rem(theme, TOAST_LAYER_EDGE_GAP)})`;

/** Cards one under the other, a gap apart. */
const STACKED_SX = { display: 'flex', flexDirection: 'column', gap: 1 } as const;

/**
 * The column. Its height is DEFINITE (top and bottom are both set) so the slot
 * can hand its children a percentage to resolve.
 */
const TOAST_VIEWPORT_SX = {
  position: 'fixed',
  top: fromEdge('top'),
  bottom: fromEdge('bottom'),
  left: sxRem(TOAST_LAYER_EDGE_GAP),
  right: sxRem(TOAST_LAYER_EDGE_GAP),
  mx: 'auto',
  maxWidth: (theme: Theme) => theme.breakpoints.values.sm,
  // Over every sheet: a toast raised from inside a stacked modal must not
  // land under it. The same height a menu portalled out of a sheet takes.
  zIndex: (theme: Theme) => stackedOverlayZIndex(theme) + 1,
  ...STACKED_SX,
  pointerEvents: 'none',
} as const;

/**
 * The bottom lane: as wide as the column, `offset` (the bar's height) plus the
 * edge gap above the bottom safe area. Its height is its content's, so it
 * covers nothing above it.
 */
function bottomLaneSx(offset: ToastLayerOffset) {
  const length = typeof offset === 'number' ? `${offset}px` : offset;
  return {
    ...TOAST_VIEWPORT_SX,
    // The card in it counts the bar out of the screen's height.
    '--toast-offset': length,
    top: undefined,
    bottom: fromEdge('bottom', `${length} + `),
  } as const;
}

/**
 * Rendered under `<body>`, not where the host mounted it: a `fixed` column
 * inside a transformed or `contain`ed ancestor is positioned against THAT box,
 * and lands wherever the app's shell happens to be. Under `<body>` it is the
 * screen's, every time.
 */
function inBody(node: React.ReactNode): React.ReactNode {
  return typeof document === 'undefined' ? node : createPortal(node, document.body);
}

/**
 * Where toasts are drawn, over the page and every sheet: centred, as wide as a
 * phone and no wider (`sm`), 12 design px off the edges and the safe area. It takes no
 * room in the page and no taps (only the cards do), so the page under its gaps
 * stays usable.
 *
 * It carries `data-ui-toast-column`: everything in it either leaves on its own
 * or has a close button, which is what lets a screen-review probe treat a
 * control it briefly covers differently from one a fixed bar covers for good.
 */
export function ToastLayer({ edge = 'top', offset = 0, testId, children }: ToastLayerProps): React.JSX.Element {
  const announced = useStaysAnnounced();
  const top = edge === 'top';
  return (
    <>
      {inBody(
        <Box
          ref={announced}
          data-testid={testId}
          data-ui-toast-column={top ? '' : undefined}
          sx={top ? TOAST_VIEWPORT_SX : bottomLaneSx(offset)}
        >
          {/* The marker sits INSIDE the fixed lane, never on it, on an element that draws no box
              (`display: contents`): hosts move the top column with `[data-ui-toast-column]`
              rules (a `top` under a notice, margins to a corner). On the lane a `top` would
              stretch it and draw the toast at the top; on a box, a margin would shrink the cards.
              With no box every such rule does nothing, while a probe's
              `closest('[data-ui-toast-column]')` still finds it. */}
          {top ? (
            children
          ) : (
            <Box data-ui-toast-column="bottom" sx={{ display: 'contents' }}>
              {children}
            </Box>
          )}
        </Box>,
      )}
    </>
  );
}

/**
 * A host may lower the column (under a notice at the top), more than a card counts on. One card alone then keeps
 * its bottom, where its buttons are, on the screen, and stands over the notice by what is missing. In a pile the
 * newest stays whole instead. Two places, as a lone card is in the queue's lane or in the slot after it.
 *
 * Alone: outside a card, nothing drawn stands beside something drawn, however deep the host nests its cards.
 */
const ALONE = ':not(:has(:not(:empty, [data-ui-overlay] *) ~ :not(:empty)))';
const LONE_IN_LANE = `&:has(+ :empty)${ALONE}`;
const LONE_IN_SLOT = `[aria-live]:empty + &${ALONE}`;

/**
 * The part of the top column that others draw into. It fills what the queue
 * leaves of the column, so a body with its own scroller gets a definite height
 * to scroll in.
 */
export function ToastSlot({ onReady, testId }: ToastSlotProps): React.JSX.Element {
  return (
    <Box
      ref={onReady}
      data-testid={testId}
      sx={{
        ...STACKED_SX,
        flex: '1 1 auto',
        minHeight: 0,
        // The margin takes the room there is, and is none when the card is the taller.
        [LONE_IN_SLOT]: { justifyContent: 'flex-end', '& > *': { marginBottom: 'auto' } },
      }}
    />
  );
}

/** Draws `children` in a slot from anywhere in the tree; they stay live where they are written. */
export function ToastSlotContent({ into, children }: ToastSlotContentProps): React.ReactPortal {
  return createPortal(outsideWords(children), into);
}

/**
 * One queue's toasts inside a polite live region that is always mounted: a live
 * region has to be in the tree before its content changes, or a screen reader
 * never hears what is added to it.
 */
export function ToastLane({ children }: ToastLaneProps): React.JSX.Element {
  return (
    <Box
      aria-live="polite"
      aria-atomic="false"
      sx={{
        ...STACKED_SX,
        flexShrink: 0,
        [LONE_IN_LANE]: { flexShrink: 1, minHeight: 0, justifyContent: 'flex-end' },
      }}
    >
      {children}
    </Box>
  );
}

/** One toast in the layer: its role, and the pauses the reader's pointer and focus ask for. */
export function ToastFrame({ role, live, onPause, onResume, children }: ToastFrameProps): React.JSX.Element {
  return (
    <Box
      role={role}
      aria-live={live}
      onMouseEnter={onPause}
      onMouseLeave={onResume}
      onFocus={onPause}
      onBlur={onResume}
      sx={{ flexShrink: 0 }}
    >
      {children}
    </Box>
  );
}
