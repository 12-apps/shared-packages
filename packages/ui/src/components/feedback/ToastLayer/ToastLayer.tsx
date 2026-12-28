import Box from '@mui/material/Box/index.js';
import type { Theme } from '@mui/material/styles/index.js';
import * as React from 'react';
import { createPortal } from 'react-dom';

import { useStaysAnnounced } from './stays-announced';
import { CardFloorContext } from './toast-room.core';
import { TOAST_LAYER_EDGE_GAP, TOAST_SLOT_SHRINK } from './ToastLayer.metrics';
import type {
  ToastFrameProps,
  ToastLaneProps,
  ToastLayerOffset,
  ToastLayerProps,
  ToastSlotContentProps,
  ToastSlotProps,
} from './ToastLayer.types';
import { useKeyboardCover } from '../../../platform/keyboard-cover';
import { stackedOverlayZIndex } from '../../../tokens/layers';
import { rem, sxRem } from '../../../tokens/relative';

/**
 * The column. Its height is DEFINITE (top and bottom are both set) so the slot
 * can hand its children a percentage to resolve.
 */
export const TOAST_VIEWPORT_SX = {
  position: 'fixed',
  top: (theme: Theme) => `calc(env(safe-area-inset-top, 0px) + ${rem(theme, TOAST_LAYER_EDGE_GAP)})`,
  bottom: (theme: Theme) => `calc(env(safe-area-inset-bottom, 0px) + ${rem(theme, TOAST_LAYER_EDGE_GAP)})`,
  left: sxRem(TOAST_LAYER_EDGE_GAP),
  right: sxRem(TOAST_LAYER_EDGE_GAP),
  mx: 'auto',
  maxWidth: (theme: Theme) => theme.breakpoints.values.sm,
  // Over every sheet: a toast raised from inside a stacked modal must not
  // land under it. The same height a menu portalled out of a sheet takes.
  zIndex: (theme: Theme) => stackedOverlayZIndex(theme) + 1,
  display: 'flex',
  flexDirection: 'column',
  gap: 1,
  pointerEvents: 'none',
} as const;

const lengthOf = (offset: ToastLayerOffset): string => (typeof offset === 'number' ? `${offset}px` : offset);

/** What the layer clears at the bottom: the bar over the safe area, or an open keyboard, whichever is taller. */
const clearOf = (bar: string, keyboard: number): string => {
  const rest = `env(safe-area-inset-bottom, 0px) + ${bar}`;
  return keyboard === 0 ? rest : `max(${rest}, ${lengthOf(keyboard)})`;
};

/**
 * The bottom lane: as wide as the column, `offset` (the bar's height) plus the
 * edge gap above the bottom safe area. Its height is its content's, so it
 * covers nothing above it, and never more than the screen has.
 */
function bottomLaneSx(offset: ToastLayerOffset, keyboard: number) {
  const clear = clearOf(lengthOf(offset), keyboard);
  return {
    ...TOAST_VIEWPORT_SX,
    top: undefined,
    bottom: (theme: Theme) => `calc(${clear} + ${rem(theme, TOAST_LAYER_EDGE_GAP)})`,
    maxHeight: (theme: Theme) =>
      `calc(100% - env(safe-area-inset-top, 0px) - (${clear}) - ${rem(theme, 2 * TOAST_LAYER_EDGE_GAP)})`,
    // The toast nearest the bar is the newest: with no room for all, the others leave at the top.
    '& > * > *': { justifyContent: 'flex-end' },
  } as const;
}

/** The top column over an open keyboard. */
const overKeyboard = (keyboard: number) =>
  keyboard === 0
    ? TOAST_VIEWPORT_SX
    : { ...TOAST_VIEWPORT_SX, bottom: (theme: Theme) => `calc(${clearOf('0px', keyboard)} + ${rem(theme, TOAST_LAYER_EDGE_GAP)})` };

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
  const keyboard = useKeyboardCover();
  if (edge === 'top') {
    return (
      <>
        {inBody(
          <Box ref={announced} data-testid={testId} data-ui-toast-column="" sx={overKeyboard(keyboard)}>
            {children}
          </Box>,
        )}
      </>
    );
  }
  return (
    <>
      {inBody(
        <Box ref={announced} data-testid={testId} sx={bottomLaneSx(offset, keyboard)}>
          {/* The marker sits INSIDE the fixed lane, never on it, on an element that draws no box
              (`display: contents`): hosts move the top column with `[data-ui-toast-column]`
              rules (a `top` under a notice, margins to a corner). On the lane a `top` would
              stretch it and draw the toast at the top; on a box, a margin would shrink the cards.
              With no box every such rule does nothing, while a probe's
              `closest('[data-ui-toast-column]')` still finds it. */}
          <Box data-ui-toast-column="bottom" sx={{ display: 'contents' }}>
            {children}
          </Box>
        </Box>,
      )}
    </>
  );
}

/**
 * The part of the top column that others draw into. It fills what the queue
 * leaves of the column, so a body with its own scroller gets a definite height
 * to scroll in. On a short screen it gives way first, all of it, before the queue.
 */
export function ToastSlot({ onReady, testId }: ToastSlotProps): React.JSX.Element {
  return (
    <Box
      ref={onReady}
      data-testid={testId}
      sx={{ display: 'flex', flexDirection: 'column', gap: 1, flex: `1 ${TOAST_SLOT_SHRINK} auto`, minHeight: 0 }}
    />
  );
}

/** Draws `children` in a slot from anywhere in the tree; they stay live where they are written. */
export function ToastSlotContent({ into, children }: ToastSlotContentProps): React.ReactPortal {
  return createPortal(children, into);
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
      sx={{ display: 'flex', flexDirection: 'column', gap: 1, minHeight: 0 }}
    >
      {children}
    </Box>
  );
}

/**
 * One toast in the layer: its role, and the pauses the reader's pointer and
 * focus ask for. With a card in it, it gives way in height down to the card's
 * floor, and alone on the screen as far as it has to.
 */
export function ToastFrame({ role, live, onPause, onResume, children }: ToastFrameProps): React.JSX.Element {
  const [floor, setFloor] = React.useState(0);
  return (
    <Box
      role={role}
      aria-live={live}
      onMouseEnter={onPause}
      onMouseLeave={onResume}
      onFocus={onPause}
      onBlur={onResume}
      sx={
        floor === 0
          ? { flexShrink: 0 }
          : { display: 'flex', flexDirection: 'column', minHeight: lengthOf(floor), '&:only-child': { minHeight: 0 } }
      }
    >
      <CardFloorContext.Provider value={setFloor}>{children}</CardFloorContext.Provider>
    </Box>
  );
}
