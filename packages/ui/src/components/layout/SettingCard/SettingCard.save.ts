import { useCallback, useEffect, useRef, useState } from 'react';

import type { SettingErrorFormatter, SettingSaveResult } from './SettingCard.base';

/** The sentence a rejected save shows: the host's, else the copy's fallback. */
export function saveErrorMessage(
  error: unknown,
  formatError: SettingErrorFormatter | undefined,
  fallback: string,
): string {
  return formatError?.(error) ?? fallback;
}

/**
 * Runs a save that may or may not be async and reports how it went.
 *
 * `Promise.resolve().then(save)` rather than `await save()`: it also catches a
 * handler that throws SYNCHRONOUSLY, which an `await` inside `try` would too —
 * but it keeps the pending state visible for one tick even when the handler
 * returns nothing, so a save never "succeeds" in the middle of the click that
 * started it. A sequence id drops the outcome of a run the card has since
 * abandoned (closed, or started again).
 */
export function useSaveRunner(formatError: SettingErrorFormatter | undefined, fallback: string) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(
    () => () => {
      // Unmounted: whatever is still in flight has nobody left to report to.
      seq.current += 1;
    },
    [],
  );

  const run = useCallback(
    async (save: () => SettingSaveResult): Promise<boolean> => {
      const mine = (seq.current += 1);
      setSaving(true);
      setError(null);
      try {
        await Promise.resolve().then(save);
        if (seq.current !== mine) return false;
        setSaving(false);
        return true;
      } catch (cause) {
        if (seq.current !== mine) return false;
        setSaving(false);
        setError(saveErrorMessage(cause, formatError, fallback));
        return false;
      }
    },
    [formatError, fallback],
  );

  const reset = useCallback(() => {
    seq.current += 1;
    setSaving(false);
    setError(null);
  }, []);

  // Drops the line a rejected save left, and nothing else: unlike `reset` it
  // keeps the sequence id, so a save still in flight reports its own outcome.
  const dismissError = useCallback(() => setError(null), []);

  return { saving, error, run, reset, dismissError };
}

/**
 * A switch that saves the moment it flips.
 *
 * It shows the flip at once (`pending`) and holds it while the save runs; a
 * success hands back to the host's `checked`, which by then says the same
 * thing, and a failure drops `pending` so the switch returns to what is
 * actually saved. A flip while one is in flight is ignored rather than queued:
 * two racing writes of a boolean have no right answer.
 */
export function useAsyncSwitch(options: {
  checked: boolean;
  onChange: (checked: boolean) => SettingSaveResult;
  formatError: SettingErrorFormatter | undefined;
  fallback: string;
}) {
  const { checked, onChange, formatError, fallback } = options;
  const [pending, setPending] = useState<boolean | null>(null);
  const { saving, error, run, reset } = useSaveRunner(formatError, fallback);

  // A save error describes the value it failed to write. Once the host's
  // persisted value moves (another control saved it), that error is stale.
  const persisted = useRef(checked);
  useEffect(() => {
    if (persisted.current === checked) return;
    persisted.current = checked;
    reset();
  }, [checked, reset]);

  const flip = useCallback(
    async (next: boolean) => {
      if (saving) return;
      setPending(next);
      await run(() => onChange(next));
      setPending(null);
    },
    [saving, run, onChange],
  );

  return { shown: pending ?? checked, saving, error, flip };
}
