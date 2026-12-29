import type * as React from 'react';

import type { BoxAlign } from '../../layout/Box/Box.base';

/**
 * THE PARTS A TOAST QUEUE IS DRAWN WITH, FOR BOTH RENDERERS (FUT-7304).
 *
 * They hold no queue: what is raised, how long it stays and in which order it
 * is drawn belong to whoever composes them (`@12-apps/notifications/toast`).
 */

/** The full-height column at the top of the screen, or the lane docked above its bottom bar. */
export type ToastLayerEdge = 'top' | 'bottom';

export type ToastCardSeverity = 'neutral' | 'success' | 'info' | 'warning' | 'error' | 'loading';

/** The severities with a colour of their own. */
export type ToastCardSignal = Exclude<ToastCardSeverity, 'neutral' | 'loading'>;

export interface ToastLayerBaseProps {
  /** `top` (default) spans the screen, so what is in it can fill what is left; `bottom` is as tall as its content. */
  edge?: ToastLayerEdge;
  testId?: string;
  children?: React.ReactNode;
}

/** The toasts of one queue, announced politely as they arrive. Keep it mounted while it is empty. */
export interface ToastLaneProps {
  children?: React.ReactNode;
}

/** One toast's place in the layer: what it is to a screen reader, and when its clock should stop. */
export interface ToastFrameProps {
  /** `alert` interrupts. Leave it out inside a `ToastLane`, whose region already speaks. */
  role?: 'alert' | 'status';
  /** Its own live region, for a toast outside a `ToastLane`. */
  live?: 'assertive' | 'polite';
  /** The reader is on it: the pointer or a finger over it, or the focus inside it. */
  onPause: () => void;
  onResume: () => void;
  children: React.ReactNode;
}

export interface ToastSurfaceBaseProps {
  children: React.ReactNode;
  /** Where the card stands across its column, as `Box`'s own. Unset, it fills the column; any other value but `stretch` leaves it as wide as its content. */
  alignSelf?: BoxAlign;
  testId?: string;
}

/** The quiet line under a queue ("+2 more"), on the toast's own surface. */
export interface ToastNoteProps {
  children: string;
  testId?: string;
}

export interface ToastCardAction {
  label: string;
  disabled?: boolean;
  testId?: string;
}

export interface ToastCardProps<A extends ToastCardAction = ToastCardAction> {
  message: React.ReactNode;
  severity: ToastCardSeverity;
  title?: string;
  actions: readonly A[];
  dismissible: boolean;
  dismissLabel: string;
  testId?: string;
  onAction: (action: A) => void;
  onClose: () => void;
}
