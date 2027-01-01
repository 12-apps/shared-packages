import { inkOnData } from '../../tokens/ink-among';
import type { InkTheme } from '../../tokens/ink-for';
import { neutralTones } from '../../tokens/neutral-tones';
import type { RendererTheme } from '../../tokens/renderer-theme';

/** The bubble a drawing explains one of its parts in: the library's own dark tooltip, whole, so that its words read at any declared number. MUI's lets what is behind it through. */
export const hintPaint = (theme: InkTheme & RendererTheme) => {
  const { inverseSurface } = neutralTones(theme);
  return { backgroundColor: inverseSurface, color: inkOnData(theme, inverseSurface, []) };
};

/** The `slotProps` that hand MUI's tooltip that bubble. */
export const HINT_SLOT = { tooltip: { sx: hintPaint } };
