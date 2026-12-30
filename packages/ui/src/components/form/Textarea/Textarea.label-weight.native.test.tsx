import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Textarea } from './Textarea.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

/** `labelWeight`, by the names `Text` has (FUT-9455). */
describe('Textarea labelWeight (native)', () => {
  const theme = createUiTheme({ mode: 'light' });
  const weight = (node: React.ReactElement): string => {
    const { unmount } = render(<UiProvider theme={theme}>{node}</UiProvider>);
    const painted = screen.getByText('Note').style.fontWeight;
    unmount();
    return painted;
  };

  it('draws the label medium when unset, as before', () => {
    expect(weight(<Textarea label="Note" />)).toBe('500');
  });

  it.each([['normal', '400'], ['bold', '700']] as const)('draws %s as %s', (name, value) => {
    expect(weight(<Textarea label="Note" labelWeight={name} />)).toBe(value);
  });
});
