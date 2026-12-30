/**
 * The status pill's words against its own ground, both read off what a
 * renderer painted: the ground, tinted, laid over the paper it stands on.
 */
import { getContrastRatio } from '@12-apps/ui/tokens/color';
import { screen, within } from '@testing-library/react';

const channels = (color: string): number[] => (color.match(/[\d.]+/gu) ?? []).map(Number);

/** `top` laid over an opaque `under`, both `rgb()` or `rgba()`. */
function over(top: string, under: string): string {
  const [paper, tint] = [channels(under), channels(top)];
  const alpha = tint[3] ?? 1;
  return `rgb(${[0, 1, 2].map((at) => Math.round((tint[at] ?? 0) * alpha + (paper[at] ?? 0) * (1 - alpha))).join(', ')})`;
}

/** The contrast of the one pill drawn, on the ground of the element `paper` names. */
export function statusContrast(paper: string): number {
  const card = getComputedStyle(screen.getByTestId(paper)).backgroundColor;
  const pill = screen.getByTestId('domain-status');
  const ground = over(getComputedStyle(pill).backgroundColor, card);
  const words = within(pill).getByText(pill.textContent ?? '');
  return getContrastRatio(over(getComputedStyle(words).color, ground), ground);
}
