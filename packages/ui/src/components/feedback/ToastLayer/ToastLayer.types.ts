import type * as React from 'react';

import type { ToastLayerBaseProps, ToastSurfaceBaseProps } from './ToastLayer.base';

export type {
  ToastCardAction,
  ToastCardProps,
  ToastCardSeverity,
  ToastCardSignal,
  ToastFrameProps,
  ToastLaneProps,
  ToastLayerEdge,
  ToastNoteProps,
} from './ToastLayer.base';

/** A distance from the bottom: a CSS length (`'var(--bar-height, 0px)'`), not a percentage, or a number of px. */
export type ToastLayerOffset = string | number;

export interface ToastLayerProps extends ToastLayerBaseProps {
  /** With `edge="bottom"`: how far above the safe area the lane sits, the height of the host's bottom bar. */
  offset?: ToastLayerOffset;
}

/** What `ToastSlot` hands over and `ToastSlotContent` draws into. */
export type ToastSlotHandle = HTMLElement;

export interface ToastSlotProps {
  /** Called with the handle when the slot mounts, and with `null` when it goes. Pass a stable function. */
  onReady: (slot: ToastSlotHandle | null) => void;
  testId?: string;
}

export interface ToastSlotContentProps {
  into: ToastSlotHandle;
  children: React.ReactNode;
}

export interface ToastSurfaceProps extends ToastSurfaceBaseProps {
  sx?: Record<string, unknown>;
}
