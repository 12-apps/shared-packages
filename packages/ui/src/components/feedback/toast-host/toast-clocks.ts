import * as React from 'react';

type Timers = Map<string, ReturnType<typeof setTimeout>>;

function clearTimers(timers: Timers): void {
  timers.forEach((timer) => clearTimeout(timer));
  timers.clear();
}

/**
 * One clock per raised toast that has a lifetime, following the list itself: a
 * toast that leaves takes its clock with it, and a provider that unmounts (its
 * screen was popped) leaves none running.
 *
 * `lifetimeOf` answers in ms, `null` for a toast that stays until dismissed;
 * it is a module's function, not one made in a render.
 */
export function useToastClocks<Item extends { id: string }>(
  toasts: Item[],
  lifetimeOf: (toast: Item) => number | null,
  removeToast: (id: string) => void,
): void {
  const [timers] = React.useState<Timers>(() => new Map());

  React.useEffect(() => {
    const raised = new Set(toasts.map((toast) => toast.id));
    timers.forEach((timer, id) => {
      if (raised.has(id)) return;
      clearTimeout(timer);
      timers.delete(id);
    });
    toasts.forEach((toast) => {
      const lifetime = lifetimeOf(toast);
      if (lifetime === null || timers.has(toast.id)) return;
      timers.set(toast.id, setTimeout(() => removeToast(toast.id), lifetime));
    });
  }, [toasts, lifetimeOf, removeToast, timers]);

  React.useEffect(() => () => clearTimers(timers), [timers]);
}
