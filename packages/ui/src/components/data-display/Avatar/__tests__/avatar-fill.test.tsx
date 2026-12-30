/** A background the store chose (`fill`), under the ink the avatar's accent already has (FUT-9320). */
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { createUiTheme } from '../../../../tokens/theme';
import { Avatar } from '../Avatar';

const STORE = 'rgb(180, 40, 40)';

class FailingImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  set src(_value: string) {
    queueMicrotask(() => this.onerror?.());
  }
}

const look = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));

describe('an Avatar on the store\'s own colour', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each(['light', 'dark'] as const)('paints the fill and keeps the ink in %s', (mode) => {
    render(
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(createUiTheme({ mode })))}>
        <Avatar dataTestId="plain">PS</Avatar>
        <Avatar fill={STORE} dataTestId="store">PS</Avatar>
      </ThemeProvider>,
    );
    expect(look('store').backgroundColor).toBe(STORE);
    expect(look('store').color).toBe(look('plain').color);
    expect(screen.getByTestId('store')).not.toHaveAttribute('fill');
  });

  it('shows a failed image in the error colours, not on the fill', async () => {
    vi.stubGlobal('Image', FailingImage);
    render(<Avatar src="https://example.test/broken.jpg" fallback="PS" fill={STORE} dataTestId="a" />);
    await waitFor(() => expect(screen.getByTestId('a')).toHaveTextContent('PS'));
    expect(look('a').backgroundColor).not.toBe(STORE);
  });
});
