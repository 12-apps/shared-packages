import type * as React from 'react';

import type { ToastLayerBaseProps, ToastSurfaceBaseProps } from './ToastLayer.base';
import type { PortalStore } from '../../utility/Portal/portal-store.native';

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

/** A distance from the bottom, in dp. A device has no CSS length to follow. */
export type ToastLayerOffset = number;

export interface ToastLayerProps extends ToastLayerBaseProps {
  /** With `edge="bottom"`: how far above the safe area the lane sits, the height of the host's bottom bar. */
  offset?: ToastLayerOffset;
}

/** What `ToastSlot` hands over and `ToastSlotContent` draws into. Opaque: pass it on, read nothing from it. */
export type ToastSlotHandle = PortalStore;

export interface ToastSlotProps {
  /** Called with the handle when the slot mounts, and with `null` when it goes. Pass a stable function. */
  onReady: (slot: ToastSlotHandle | null) => void;
  testId?: string;
}

export interface ToastSlotContentProps {
  into: ToastSlotHandle;
  children: React.ReactNode;
}

export type ToastSurfaceProps = ToastSurfaceBaseProps;
