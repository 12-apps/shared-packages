/**
 * The attention button's vibration in a BROWSER; `attention-vibration.native.ts`
 * is the phone's.
 *
 * It is `navigator.vibrate`: Chrome on Android. Safari on iPhone — and so every
 * browser there — does not implement it, and desktops have nothing to shake.
 * `canVibrate()` is what the settings read to say so.
 */
import { useSyncExternalStore } from 'react';

import type { AttentionSeverity } from '../core';

const URGENT_BUZZ = [300, 120, 300, 120, 300];
const CALM_BUZZ = [120];

/** Can this device vibrate from a web page? */
export function canVibrate(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  // A desktop browser may expose the call with nothing to shake.
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(pointer: coarse)').matches
    : false;
}

const noSubscription = (): (() => void) => () => undefined;

/** `canVibrate()` for a render: false on the server and in the first paint's hydration. */
export function useCanVibrate(): boolean {
  return useSyncExternalStore(noSubscription, canVibrate, () => false);
}

export function vibrateFor(severity: AttentionSeverity): void {
  try {
    if (canVibrate()) navigator.vibrate(severity === 'calm' ? CALM_BUZZ : URGENT_BUZZ);
  } catch {
    // Refused (no user gesture yet): the button still says it.
  }
}
