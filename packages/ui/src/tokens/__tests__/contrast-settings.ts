import { createUiTheme, type UiTheme } from '../theme';

/** The text and mark numbers a theme declares, by mode: the defaults, and a strict host's. */
export const CONTRAST_SETTINGS = (['light', 'dark'] as const).flatMap((mode) => ([[4.5, 3], [7, 4.5]] as const).map(([text, nonText]) => [mode, text, nonText] as const));

const PAGES = { light: { default: '#fafafa', paper: '#ffffff' }, dark: { default: '#121212', paper: '#1e1e1e' } };

/** A theme that declares `text` and `nonText`, with the host's own `primary` where one is given. */
export const settingTheme = (mode: 'light' | 'dark', text: number, nonText: number, primary?: string): UiTheme =>
  createUiTheme({ mode, contrast: { text, nonText }, palette: { background: PAGES[mode], ...(primary && { primary }) } });

/** The page and the card of `theme`. */
export const pagesOf = ({ palette: { background } }: UiTheme): string[] => [background.default, background.paper];
