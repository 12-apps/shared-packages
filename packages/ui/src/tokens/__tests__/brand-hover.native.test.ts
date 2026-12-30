import { describe, expect, it } from 'vitest';

import { HOVERED, paintsHover } from './brand-hover.cases';
import { chipPaint } from '../../components/data-display/Chip/Chip.look.native';
import { cardSurface } from '../../components/layout/Card/Card.look.native';
import { itemStyle } from '../../components/navigation/Pagination/Pagination.look.native';
import { createUiTheme } from '../theme';

const base = createUiTheme();
const theme = { ...base, palette: { ...base.palette, primary: HOVERED } };

describe('a solid under the ink of the theme is pressed on the fill the theme states for it, native (FUT-8028)', () => {
  it.each<[string, () => unknown]>([
    ['Pagination', () => itemStyle(theme, { variant: 'default', size: 'md', color: 'primary' }, { selected: true, disabled: false, pressed: true })],
    ['Chip', () => chipPaint(theme, 'filled', 'primary', false).pressed],
    ['Card gradient', () => cardSurface(theme, 'gradient', true).hover],
  ])('%s', (_name, styles) => {
    expect(paintsHover(styles())).toEqual([true, false]);
  });
});
