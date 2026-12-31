/**
 * EACH PART OF A BANNER IS WRITTEN IN ITS OWN CALCULATED INK (FUT-4519, FUT-8233).
 *
 * What each ink reads at is `tokens/__tests__/notice.test.ts`, and the rules of the pointer states are
 * `Alert/__tests__/alert-pointer-ink.test.tsx`, which the Banner shares; this holds what the Banner paints.
 */
import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { bannerNotice, solidOnNotice } from '../../../../tokens/notice';
import { createUiTheme } from '../../../../tokens/theme';
import { Banner } from '../Banner';

const ROLE = { info: 'info', success: 'success', warning: 'warning', critical: 'error' } as const;
const VARIANTS = Object.keys(ROLE) as (keyof typeof ROLE)[];

/** `value` as jsdom writes a computed colour. */
const asRgb = (value: string): string => {
  const probe = document.createElement('i');
  probe.style.color = value;
  return probe.style.color;
};
const colour = (testId: string): string => getComputedStyle(screen.getByTestId(testId)).color;

describe.each(['light', 'dark'] as const)('a %s-mode Banner', (mode) => {
  describe.each([4.5, 7])('on a theme that declares %s', (text) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text } })));

    // jsdom settles two rules by their order and not by their specificity: MUI's own go in first.
    beforeAll(() => {
      render(<ThemeProvider theme={theme}><Banner className="banner-glass" title="t" dismissible dismissLabel="Fechar" /></ThemeProvider>);
    });

    it.each(VARIANTS)('paints the %s variant in the inks of its notice', (variant) => {
      const { unmount } = render(
        <ThemeProvider theme={theme}>
          <Banner
            variant={variant}
            title="Atenção"
            description="mensagem"
            dismissible
            dismissLabel="Fechar"
            data-testid="b"
            actions={[
              { label: 'Ver', onClick: () => undefined, variant: 'primary' },
              { label: 'Depois', onClick: () => undefined, variant: 'secondary' },
            ]}
          />
        </ThemeProvider>,
      );
      const role = theme.palette[ROLE[variant]];
      const { inks } = bannerNotice(theme, role);
      expect(colour('b')).toBe(asRgb(inks.rest.word));
      expect(colour('b-icon')).toBe(asRgb(inks.rest.mark));
      expect(colour('b-close')).toBe(asRgb(inks.rest.close));
      expect(getComputedStyle(screen.getByText('Ver')).color).toBe(asRgb(solidOnNotice(theme, role).ink));
      // The banner's own words, whose ink follows its states.
      expect(getComputedStyle(screen.getByText('Depois')).color).toBe('inherit');
      unmount();
    });
  });
});

it('draws the halo under the icon, whose ink is calculated on it', () => {
  render(<Banner variant="info" title="t" dismissLabel="Fechar" data-testid="h" />);
  expect(getComputedStyle(screen.getByTestId('h-icon')).isolation).toBe('isolate');
});
