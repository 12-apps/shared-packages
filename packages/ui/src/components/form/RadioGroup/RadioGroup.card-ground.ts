import type { Theme } from '@mui/material/styles/index.js';

import { CARD_TINT, CARD_WASH } from './RadioGroup.metrics';
import { getColorFromTheme, isCompactCard, type SurfaceFlags } from './RadioGroup.styles';
import { glassOf, paneOf } from '../../../tokens/glass';
import { fillAround, type PartPaint } from '../../../tokens/page-around';
import { heldOnFill } from '../../../tokens/words-on-fill';

const pane = (color: string, share: number): string => glassOf(paneOf(color, share));

/** What a roomy card lays over what is around it: its paper at rest, or, chosen, its tint, the pointer's, and the wash that grows over them. */
function roomyLayers(theme: Theme, { selected, customColor = 'primary', glass, gradient }: SurfaceFlags): string[][] {
  const { main, light = main } = getColorFromTheme(theme, customColor);
  const share = glass ? CARD_TINT.glass : CARD_TINT.roomy;
  const resting = pane(selected ? main : theme.palette.background.paper, share);
  if (!selected) return [[resting]];
  const swept = gradient ? [pane(main, CARD_WASH), pane(light, CARD_TINT.roomy)] : [];
  return [[resting, pane(main, CARD_TINT.hovered), ...swept], [pane(main, 0), pane(main, CARD_WASH)]];
}

/** What a card paints under its words, for `OnPage`: its paper, or the see-through look `radioCardSx` gives a chosen or a glass one. */
export function radioCardPaint(theme: Theme, flags: SurfaceFlags): PartPaint {
  const { selected, customColor = 'primary', customSize, glass } = flags;
  const compact = isCompactCard(customSize);
  if (!selected && (compact || !glass)) return {};
  return { veil: true, layers: compact ? [[pane(getColorFromTheme(theme, customColor).main, CARD_TINT.compact)]] : roomyLayers(theme, flags) };
}

/** The hue a chosen card writes its name in, or the nearest shade of it that reads where the card lets a fill through. */
export const cardHue = (color: string) => (theme: Theme): string =>
  fillAround(theme) ? heldOnFill(theme, getColorFromTheme(theme, color).main) : `${color}.main`;
