import { WHITE } from './shadow';
import type { PaintedRole } from './role-paint';
import type { UiTheme } from './theme';

/** The web's `fieldWell` and `controlNeutral` (`./ink`), over the native theme: the same two names and the same values. */

/** The well of a field on a tinted panel: white in light mode, the paper itself in dark mode, where white would glare. */
export const fieldWell = ({ mode, palette }: UiTheme): string => (mode === 'dark' ? palette.background.paper : WHITE);

/** The controls' own grey, which is not a badge's `neutral`. Too dark a line on a dark theme, where the quiet ink draws it. */
export const controlNeutral = ({ palette }: UiTheme): PaintedRole => ({ main: palette.grey[700], ink: palette.text.secondary });
