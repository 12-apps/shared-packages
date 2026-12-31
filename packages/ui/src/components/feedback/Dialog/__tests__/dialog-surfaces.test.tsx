/**
 * The paper's frosted and gradient surfaces, and where the actions sit: what the
 * Dialog's shared rules draw (FUT-9457 moved them to one place each).
 */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Dialog, DialogActions } from '../index';

afterEach(cleanup);

const theme = createTheme({ palette: { primary: { main: '#6366f1' }, secondary: { main: '#ec4899' } } });

function draw(ui: ReactElement) {
  return render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
}

/** Every rule emotion wrote, as text: jsdom drops `backdrop-filter` and gradients from the computed style. */
const written = () => Array.from(document.querySelectorAll('style'), (tag) => tag.textContent).join('');

describe('Dialog surfaces', () => {
  it.each([
    ['the glass variant', { variant: 'glass' as const }],
    ['the default one under glass', { glass: true }],
  ])('frosts the paper of %s', (_, props) => {
    draw(
      <Dialog open {...props}>
        x
      </Dialog>,
    );
    expect(written()).toContain('background-color:rgba(255, 255, 255, 0.1);');
    expect(written()).toContain('backdrop-filter:blur(1.25rem);');
    expect(written()).toContain('border:1px solid rgba(99, 102, 241, 0.2);');
  });

  it('draws the gradient across the paper', () => {
    draw(
      <Dialog open gradient>
        x
      </Dialog>,
    );
    expect(written()).toContain('linear-gradient(135deg, rgba(99, 102, 241, 0.1), rgba(236, 72, 153, 0.1))');
  });

  it.each([
    ['left', 'flex-start'],
    ['center', 'center'],
    ['right', 'flex-end'],
    ['space-between', 'space-between'],
  ] as const)('puts the actions at the %s', (alignment, justify) => {
    draw(
      <Dialog open>
        <DialogActions alignment={alignment} dataTestId="d">
          actions
        </DialogActions>
      </Dialog>,
    );
    expect(getComputedStyle(screen.getByTestId('d-actions')).justifyContent).toBe(justify);
  });
});
