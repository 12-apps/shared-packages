import { describe, expect, it } from 'vitest';

import { mix } from '../../../../tokens/color';
import { inkOf, type InkSource } from '../Text.ink';

describe('the ink on a fixed white, of a source that hands no theme', () => {
  const source = (mode: InkSource['mode']): InkSource => ({
    mode,
    text: { primary: '#fff', secondary: '#ccc' },
    paper: '#121212',
    page: '#000',
    role: { light: '#ffb74d', main: '#ffa726', dark: '#f57c00', contrastText: '#000' },
  });

  it('is the role by day, and the role darkened by night', () => {
    expect(inkOf('warning', 'onWhite', source('light'))).toBe('#ffa726');
    expect(inkOf('warning', 'onWhite', source('dark'))).toBe(mix('#ffa726', '#000', 0.35));
  });
});
