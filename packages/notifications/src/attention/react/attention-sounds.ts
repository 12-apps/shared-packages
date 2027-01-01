/** What a host may hand in for the attention button to sound with, in a browser and on a phone alike. */
import type { AttentionSeverity } from '../core';

export interface AttentionSounds {
  /**
   * Sound files, one per loudness, for a BROWSER: the synthesised tones stand
   * in for any left out. A phone does not read them.
   */
  readonly urgent?: string;
  readonly calm?: string;
  /**
   * The host's own player. React Native has none, so ON A PHONE THIS IS THE
   * ONLY SOUND: leave it out and the phone is silent, whatever the person's
   * sound setting says.
   *
   * In a browser it is optional. Given, it plays every sound in place of the
   * files and the tones, and waking the audio on a first tap is the host's too;
   * left out, the files and the tones play.
   *
   * One that throws or rejects is ignored: the vibration and the button go on.
   */
  readonly play?: (severity: AttentionSeverity) => void | Promise<void>;
}

/** Sound through the host's player. Whatever it throws or rejects with stops here. */
export async function playThroughHost(
  play: NonNullable<AttentionSounds['play']>,
  severity: AttentionSeverity,
): Promise<void> {
  try {
    await play(severity);
  } catch {
    // The device refused the sound: the button still says it.
  }
}
