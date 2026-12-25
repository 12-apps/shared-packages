import { blend, decomposeColor } from '../../../../tokens/color';
import { createUiTheme } from '../../../../tokens/theme';

/** What shows where nothing paints: the story canvas, the day theme's white paper. */
const CANVAS = createUiTheme({ mode: 'light' }).palette.background.paper;

/**
 * The ground `node`'s text is read against in a native story's play, as the
 * eye sees it: the first painted `backgroundColor` at or above it
 * (react-native-web paints every `bg` as one), a translucent wash flattened
 * over the ground under it, and the canvas where nothing paints.
 */
export function drawnGround(node: Element | null): string {
  for (let at: Element | null = node; at !== null; at = at.parentElement) {
    const ground = getComputedStyle(at).backgroundColor;
    const opacity = ground === 'transparent' ? 0 : (decomposeColor(ground).values[3] ?? 1);
    if (opacity === 0) continue;
    return opacity < 1 ? blend(drawnGround(at.parentElement), ground, opacity) : ground;
  }
  return CANVAS;
}
