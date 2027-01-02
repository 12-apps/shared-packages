/** The `Menubar`'s brand marks and words, for a theme no ratio is read from (FUT-8241). */
import { shareOf } from '../../../../tokens/color';
import type { UiTheme } from '../../../../tokens/theme';
import { type BarProps, barPaint, groupPaint } from '../Menubar.paint';

type Of = Record<string, (theme: UiTheme) => string>;

const washed = (ink: string): string => shareOf(ink, 0.08);
const paint = (theme: UiTheme, props: BarProps) => barPaint(theme, { ...props, role: theme.palette.primary, washed });

export const MENUBAR_MARKS: Of = {
  'a bar in the primary': (theme) => paint(theme, { color: 'primary' }).ground,
  'the line under it': (theme) => paint(theme, { color: 'primary', variant: 'bordered' }).line,
  'the line under a see-through one': (theme) => paint(theme, { color: 'primary', variant: 'bordered', transparent: true }).line,
  'a group': (theme) => groupPaint(theme, washed).ink,
};
export const MENUBAR_INKS: Of = {
  'the words of a bar': (theme) => paint(theme, { color: 'neutral' }).ink,
  'the words of a see-through bar': (theme) => paint(theme, { color: 'primary', transparent: true }).ink,
  'the words on the glass': (theme) => paint(theme, { variant: 'glass', glass: true }).ink,
};
