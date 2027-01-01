/**
 * Sound and vibration when something NEW needs the reader — an item that
 * arrived, or one that became more urgent. Never on a timer, never for what was
 * already on screen when the page opened, and only as loud as the device's own
 * settings allow (`./preferences.ts`).
 *
 * What a browser and a phone each do about it is `./attention-sound` and
 * `./attention-vibration`, one file per platform.
 */
import { useEffect, useRef } from 'react';

import {
  announcementBetween,
  channelWants,
  snapshotOf,
  type AttentionEntry,
  type AttentionSnapshot,
} from '../core';

import { useAttentionSound } from './attention-sound';
import type { AttentionSounds } from './attention-sounds';
import { vibrateFor } from './attention-vibration';
import type { AttentionPreferences } from './preferences';

export { playAttentionSound } from './attention-sound';
export type { AttentionSounds } from './attention-sounds';
export { canVibrate, useCanVibrate, vibrateFor } from './attention-vibration';

/**
 * Ring and buzz for each new arrival or escalation, as the device's settings
 * allow. Readings taken while `ready` is false — the host still loading — only
 * move the baseline, so what was already waiting when the page opened never
 * rings.
 */
export function useAttentionAlerts(
  entries: readonly AttentionEntry[],
  preferences: Pick<AttentionPreferences, 'sound' | 'vibration'>,
  sounds?: AttentionSounds,
  ready = true,
): void {
  const play = useAttentionSound(sounds);
  const seen = useRef<AttentionSnapshot | null>(null);
  useEffect(() => {
    const before = seen.current;
    seen.current = snapshotOf(entries);
    if (before === null || !ready) {
      if (!ready) seen.current = null;
      return;
    }
    const news = announcementBetween(before, entries);
    if (news === null) return;
    if (channelWants(preferences.sound, news.severity)) play(news.severity, sounds);
    if (channelWants(preferences.vibration, news.severity)) vibrateFor(news.severity);
  }, [entries, preferences.sound, preferences.vibration, sounds, ready, play]);
}
