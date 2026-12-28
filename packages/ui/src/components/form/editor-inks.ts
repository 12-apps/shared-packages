import { alpha } from '../../tokens/color';
import { rgbaValues } from '../../tokens/hold-contrast';
import { inkFor, type InkLayer, type InkTheme } from '../../tokens/ink-for';

/** What the two editors' inks read of a theme: MUI's on the web, `UiTheme` on native. */
export type EditorTheme = InkTheme & {
  palette: {
    mode: 'light' | 'dark';
    primary: { main: string };
    success: { main: string };
    text: { primary: string; secondary: string };
    background: { default: string; paper: string };
    action: { active: string; hover: string };
  };
};

export type ToolTone = 'default' | 'primary' | 'success';

/** A tool button's ground at rest and under the pointer: its own hue at the theme's hover share. */
const hoverLayer = (theme: EditorTheme, tone: ToolTone): InkLayer => {
  const { action } = theme.palette;
  const hue = tone === 'default' ? action.hover : theme.palette[tone].main;
  return [alpha(hue, 0), alpha(hue, rgbaValues(action.hover)[3] ?? 1)];
};

/** A toolbar glyph's ink, held at the theme's contrast for a glyph on the toolbar, at rest and hovered. */
export const toolInk = (theme: EditorTheme, tone: ToolTone, on: readonly InkLayer[]): string =>
  inkFor(theme, {
    ink: tone === 'default' ? theme.palette.action.active : theme.palette[tone].main,
    on: [...on, hoverLayer(theme, tone)],
    as: 'nonText',
  });
