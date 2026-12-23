import { Platform } from 'react-native';

/**
 * Calls `look` on every frame a browser draws, until the answer is called: for
 * what can change with no event to say so. A device has no box to read without
 * asking and waiting for the answer, so nothing is called there.
 */
export function onEachFrame(look: () => void): () => void {
  if (Platform.OS !== 'web') return () => undefined;
  const next = (): void => {
    frame = requestAnimationFrame(next);
    look();
  };
  let frame = requestAnimationFrame(next);
  return () => cancelAnimationFrame(frame);
}
