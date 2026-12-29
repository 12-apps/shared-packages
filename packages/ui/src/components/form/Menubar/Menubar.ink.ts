import { resolveContrast, type UiContrast } from '../../../tokens/contrast.core';
import { worstRatio } from '../../../tokens/hold-contrast';
import { inkOver } from '../../../tokens/ink-over';
import { fillAround, type SurfaceKeys } from '../../../tokens/page-around';

interface BarTheme extends SurfaceKeys {
  palette: { text: { primary: string } };
  contrast?: Partial<UiContrast>;
}

/**
 * The ink of a bar with no fill of its own, for both renderers: the page's, and inside a filled `Box` the one that
 * reads on what that `Box` painted, `own` (the bar's `contrastText`) where it does.
 */
export function inkWithNoFill(theme: BarTheme, own: string): string {
  const fill = fillAround(theme);
  if (!fill) return theme.palette.text.primary;
  const { text } = resolveContrast(theme.contrast);
  return worstRatio(own, fill, text) >= text ? own : inkOver([...fill], own);
}
