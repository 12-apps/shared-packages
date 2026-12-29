/**
 * The declarative door into the toast column, for a toast whose state the
 * HOST owns: a receipt whose undo greys out while its write is in flight, a
 * notice that stays until a person closes it, a refusal keyed to one card.
 *
 * `<ToastPortal>` puts anything into the column's slot; `<Toast>` puts the
 * packaged card there. Both render where the host writes them, so their props
 * are live — no store round-trip per render.
 *
 * With no `ToastHost` above them they still stand in the same place, in a
 * column of their own: a screen mounted alone (a test, a storybook, an
 * embedded board) keeps its toasts where the app would draw them.
 */
import { useCallback, type JSX, type ReactNode } from 'react';

import { ToastFrame, ToastLayer, ToastSlotContent } from '@12-apps/ui/feedback/ToastLayer';

import type { ToastAction, ToastSeverity } from '../core';
import { defaultToastDuration } from '../core';

import { ToastCard } from './toast-card';
import { useToastViewport } from './toast-host';
import { useToastClock } from './use-toast-clock';

/**
 * Render `children` in the toast column: the host's slot, or a column of their own.
 *
 * On a device the children read the contexts of the HOST, except the theme,
 * which is the one where the portal is written: put a provider they need inside
 * the portal. On the web they keep every context of where they are written.
 */
export function ToastPortal({ children }: { children: ReactNode }): JSX.Element | null {
  const viewport = useToastViewport();
  if (viewport === null) return <ToastLayer testId="toast-viewport-standalone">{children}</ToastLayer>;
  // The host's slot mounts in the host's own commit; until then, nothing.
  return viewport.slot === null ? null : <ToastSlotContent into={viewport.slot}>{children}</ToastSlotContent>;
}

export interface ToastProps {
  /** Drawn while `true`. The host decides; the toast only asks to leave through `onClose`. */
  open: boolean;
  message: ReactNode;
  severity?: ToastSeverity;
  title?: string;
  actions?: readonly ToastAction[];
  /**
   * Ask to leave after this long (`onClose('timeout')`). `null` never asks.
   * Defaults to the severity's lifetime. The clock restarts when `restartKey`
   * changes.
   */
  duration?: number | null;
  restartKey?: unknown;
  dismissible?: boolean;
  /** Interrupt a screen reader even though it is not an error. */
  assertive?: boolean;
  /** The close button's name. Defaults to the host's `dismissLabel`. */
  dismissLabel?: string;
  onClose: (reason: 'timeout' | 'close' | 'action') => void;
  testId?: string;
}

/** The props with their defaults stated once, so `OpenToast` reads as what it draws. */
function withDefaults(props: Omit<ToastProps, 'open'>) {
  const severity = props.severity ?? 'neutral';
  return {
    ...props,
    severity,
    actions: props.actions ?? [],
    dismissible: props.dismissible ?? true,
    lifetime: props.duration === undefined ? defaultToastDuration(severity) : props.duration,
    // An error interrupts a screen reader; so does a toast that asks to.
    interrupts: severity === 'error' || props.assertive === true,
  };
}

function OpenToast(props: Omit<ToastProps, 'open'>): JSX.Element {
  const { message, severity, title, actions, lifetime, restartKey, dismissible, interrupts, dismissLabel, onClose, testId } =
    withDefaults(props);
  const viewport = useToastViewport();
  const { pause, resume } = useToastClock(lifetime, restartKey, () => onClose('timeout'));
  const onAction = useCallback(
    (action: ToastAction) => {
      action.onClick();
      if (!action.keepOpen) onClose('action');
    },
    [onClose],
  );
  return (
    <ToastPortal>
      <ToastFrame
        role={interrupts ? 'alert' : 'status'}
        live={interrupts ? 'assertive' : 'polite'}
        onPause={pause}
        onResume={resume}
      >
        <ToastCard
          message={message}
          severity={severity}
          title={title}
          actions={actions}
          dismissible={dismissible}
          dismissLabel={dismissLabel ?? viewport?.dismissLabel ?? ''}
          testId={testId}
          onAction={onAction}
          onClose={() => onClose('close')}
        />
      </ToastFrame>
    </ToastPortal>
  );
}

export function Toast({ open, ...props }: ToastProps): JSX.Element | null {
  return open ? <OpenToast {...props} /> : null;
}
