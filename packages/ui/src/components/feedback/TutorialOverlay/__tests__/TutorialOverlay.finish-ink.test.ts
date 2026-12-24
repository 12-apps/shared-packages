import { describe, expect, it } from 'vitest';

import { blend, decomposeColor, getContrastRatio, recomposeColor } from '../../../../tokens/color';
import { resolveContrast } from '../../../../tokens/contrast.core';
import { CELEBRATION_GRADIENTS } from '../../../../tokens/ink.core';
import { DARK_TEXT_PRIMARY } from '../../../../tokens/ink-over';
import { finishInk } from '../TutorialOverlay.base';

/** The ink as the eye gets it: a translucent ink is laid over the fill it sits on. */
const seen = (ink: string, fill: string): number => {
  const [r = 0, g = 0, b = 0, a = 1] = decomposeColor(ink).values;
  return getContrastRatio(blend(fill, recomposeColor({ type: 'rgb', values: [r, g, b] }), a), fill);
};

describe('finishInk', () => {
  it('writes "Finalizar" in the dark ink over the mint, at AA (4.5:1) over both stops', () => {
    const ink = finishInk(CELEBRATION_GRADIENTS.mint, resolveContrast().text);
    expect(ink).toBe(DARK_TEXT_PRIMARY);
    const ratios = CELEBRATION_GRADIENTS.mint.map((stop) => seen(ink, stop));
    for (const ratio of ratios) expect(ratio).toBeGreaterThanOrEqual(4.5);
    // Measured: 12.92 and 10.67 to 1, where the white it wrote in was 1.29 and 1.64.
    expect(ratios.map((ratio) => Number(ratio.toFixed(2)))).toEqual([12.92, 10.67]);
    expect(CELEBRATION_GRADIENTS.mint.map((stop) => Number(seen('#fff', stop).toFixed(2)))).toEqual([1.29, 1.64]);
  });

  it('keeps white over a host’s dark celebration fill', () => {
    expect(finishInk(['#1b5e20', '#0d47a1'], resolveContrast().text)).toBe('#fff');
  });
});
