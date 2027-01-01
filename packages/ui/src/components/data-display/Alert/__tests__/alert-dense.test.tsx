/** `dense` (FUT-9321), web half: less room above and below, the glyph one line tall. */
import Warning from '@mui/icons-material/Warning';
import MuiAlert from '@mui/material/Alert/index.js';
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, render } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { Alert } from '../Alert';

const theme = createTheme();

// jsdom settles two rules by their order and not by their specificity: MUI's own go in first.
beforeAll(() => {
  render(<ThemeProvider theme={theme}><MuiAlert icon={<Warning />}>first</MuiAlert></ThemeProvider>);
});

const draw = (props: { dense?: boolean }) => {
  cleanup();
  const root = render(
    <ThemeProvider theme={theme}><Alert variant="warning" animate={false} description="Datas" {...props} /></ThemeProvider>,
  ).getByTestId('alert');
  const box = getComputedStyle(root);
  const icon = getComputedStyle(root.querySelector('.MuiAlert-icon') as Element);
  return { root, box: [box.paddingTop, box.paddingRight, box.paddingBottom, box.paddingLeft], icon: [icon.paddingTop, icon.paddingBottom] };
};

describe('Alert dense (web)', () => {
  // First: React says an unknown attribute once in a file.
  it('never reaches the element', () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(draw({ dense: true }).root.hasAttribute('dense')).toBe(false);
    expect(said).not.toHaveBeenCalled();
    said.mockRestore();
  });

  it('takes 12px above and below, the sides left alone, and no room round the glyph', () => {
    const { box, icon } = draw({ dense: true });
    expect(box).toEqual(['12px', '16px', '12px', '16px']);
    expect(icon).toEqual(['0px', '0px']);
  });

  it('changes nothing when absent or false', () => {
    const absent = draw({});
    expect(absent.box).toEqual(['14px', '16px', '14px', '16px']);
    const stated = draw({ dense: false });
    expect(stated.root.className).toBe(absent.root.className);
    expect(stated.icon).toEqual(absent.icon);
  });
});
