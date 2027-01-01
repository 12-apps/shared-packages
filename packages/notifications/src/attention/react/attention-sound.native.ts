/**
 * The attention button's sound on a PHONE; `attention-sound.ts` is the browser's.
 *
 * React Native has no player and no synthesiser, so the host hands its own in
 * as `sounds.play`. WITH NONE, THE PHONE IS SILENT. A phone has no autoplay
 * rule either: nothing waits for a first tap, so there is no
 * `unlockAttentionAudio` here.
 */
import type { AttentionSeverity } from '../core';

import { inBackground } from './app-background.native';
import { playThroughHost, type AttentionSounds } from './attention-sounds';

/** Play the sound for this loudness through the host's player, unless the app is in the background. */
export function playAttentionSound(severity: AttentionSeverity, sounds?: AttentionSounds): void {
  if (sounds?.play === undefined || inBackground()) return;
  void playThroughHost(sounds.play.bind(sounds), severity);
}

/** What the alerts play with. */
export function useAttentionSound(): typeof playAttentionSound {
  return playAttentionSound;
}
