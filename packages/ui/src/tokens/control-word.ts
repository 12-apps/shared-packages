import { inkFor } from './ink-for';
import { type NoticeTheme, surroundings } from './notice';

type WordTheme = NoticeTheme & { palette: { error?: { main: string }; danger?: { main: string } } };

/** The words round a control: its label, the quieter lines under it (the description, the helper), and either in error. */
export type ControlWord = 'primary' | 'secondary' | 'error';

/** The ink of a word a control writes on what lies around it (or `on`, when something else reaches under it), held at the theme's number there. MUI calls the error's role `error`, `UiTheme` calls it `danger`. */
export const controlWord = (theme: WordTheme, word: ControlWord, on: readonly string[] = surroundings(theme)): string => {
  const { text, danger, error = danger } = theme.palette;
  const ink = word === 'error' ? (error?.main ?? text.primary) : text[word];
  return inkFor(theme, { ink, on: [on] });
};
