/**
 * The attention button's vibration on a PHONE; `attention-vibration.ts` is the
 * browser's.
 *
 * Android needs `android.permission.VIBRATE` in the host's manifest. An iPhone
 * has one fixed length of buzz and reads a pattern as the waits between them,
 * so there the urgent one is a longer run of buzzes, not the same rhythm.
 */
import { Vibration } from 'react-native';

import type { AttentionSeverity } from '../core';

import { inBackground } from './app-background.native';

/** The browser's urgent pattern behind a wait of 0: React Native's first number is a wait, not a buzz. */
const URGENT_BUZZ = [0, 300, 120, 300, 120, 300];
/** One buzz, as a number: an iPhone would buzz twice for `[0, 120]`. */
const CALM_BUZZ = 120;

/** An app always has the call. React Native does not say whether the device has a motor. */
export function canVibrate(): boolean {
  return true;
}

/** `canVibrate()` for a render. */
export function useCanVibrate(): boolean {
  return canVibrate();
}

export function vibrateFor(severity: AttentionSeverity): void {
  if (inBackground()) return;
  try {
    Vibration.vibrate(severity === 'calm' ? CALM_BUZZ : URGENT_BUZZ);
  } catch {
    // Refused (no permission, no motor): the button still says it.
  }
}
