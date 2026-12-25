import { blend, decomposeColor } from '../../../../tokens/color';

/**
 * The ground `node`'s text is read against in a native story's play, as the
 * eye sees it: the first painted `backgroundColor` at or above it
 * (react-native-web paints every `bg` as one), a translucent wash flattened
 * over the ground under it. White when nothing paints, as the canvas is.
 */
export function drawnGround(node: Element | null): string {
  for (let at: Element | null = node; at !== null; at = at.parentElement) {
    const ground = getComputedStyle(at).backgroundColor;
    if (ground === 'transparent' || ground === 'rgba(0, 0, 0, 0)') continue;
    const opacity = decomposeColor(ground).values[3] ?? 1;
    return opacity < 1 ? blend(drawnGround(at.parentElement), ground, opacity) : ground;
  }
  return 'rgb(255, 255, 255)';
}
