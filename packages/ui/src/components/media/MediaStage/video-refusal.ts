import type { StageFailReason } from './MediaStage.base';

/**
 * What a rejected `play()` means, by the rejection's name. An interruption (a
 * release, a new source) is nothing. `NotSupportedError` is the engine saying the
 * SOURCE is bad: the same fact as the `error` event, which lands in the same task
 * either side of it, so it has the same reason whichever comes first.
 */
export function refusalOf(name: unknown): StageFailReason | null {
  if (name === 'AbortError') return null;
  return name === 'NotSupportedError' ? 'error' : 'play-rejected';
}
