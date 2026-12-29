import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { asPage } from './as-page';
import { ThemeProvider, createTheme, useTheme } from '../mui/styles';
import { wordsAsTyped } from '../components/layout/Box/box-colors';
import { muiThemeOptionsFrom } from '../provider/mui-bridge';
import { createUiTheme } from '../tokens/theme';
import { wordHere } from '../tokens/words-on-fill';

const page = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'dark', palette: { primary: '#d8337b' } })));
const fill = wordsAsTyped(page, '#d8337b');

const Paper = React.forwardRef<HTMLParagraphElement, { bare?: boolean }>((_, ref) => <p ref={ref}>{wordHere(useTheme(), 'primary')}</p>);
Paper.displayName = 'Paper';

const inkOf = (part: React.ReactElement): string | null => {
  const { container } = render(<ThemeProvider theme={fill}>{part}</ThemeProvider>);
  return container.textContent;
};

describe('asPage (FUT-8028)', () => {
  it('gives the part and its own hooks the inks of the page, and those of the fill where it paints nothing', () => {
    const Standing = asPage(Paper, ({ bare }) => ({ off: bare }));
    expect(wordHere(fill, 'primary')).not.toBe(page.palette.text.primary);
    expect(inkOf(<Standing />)).toBe(page.palette.text.primary);
    expect(inkOf(<Standing bare />)).toBe(wordHere(fill, 'primary'));
  });

  it('keeps the name, the statics and the ref of the part', () => {
    const Standing = asPage(Object.assign(Paper, { inlineLevel: true }));
    expect(Standing).toMatchObject({ displayName: 'Paper', inlineLevel: true });
    const ref = React.createRef<HTMLParagraphElement>();
    render(<Standing ref={ref} />);
    expect(ref.current).toBe(screen.getByText(/./));
  });
});
