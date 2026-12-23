/**
 * THE ICON'S SLOT KEEPS ITS LAYOUT UNDER EVERY LOOK.
 *
 * The slot's layout and its colour are written by two functions. Spread one
 * over the other, the colour used to replace the whole block, and MUI's own
 * `7px 0` padding came back: the icon hung below its first line (FUT-7302).
 */
import Warning from '@mui/icons-material/Warning';
import MuiAlert from '@mui/material/Alert/index.js';
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render } from '@testing-library/react';
import type React from 'react';
import { beforeAll, describe, expect, it } from 'vitest';

import { Alert } from '../Alert';
import type { AlertVariant } from '../Alert.base';

const theme = createTheme();

// jsdom settles two rules by their order in the document and not by their
// specificity, as a browser does. MUI's own rules go in first, so ours, the
// more specific ones, are also the later ones here.
beforeAll(() => {
  render(<ThemeProvider theme={theme}><MuiAlert icon={<Warning />}>first</MuiAlert></ThemeProvider>);
});

const slotOf = (ui: React.ReactElement): CSSStyleDeclaration => {
  const root = render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>).getByTestId('alert');
  return getComputedStyle(root.querySelector('.MuiAlert-icon') as Element);
};
/** A colour as the DOM writes it back. */
const asPainted = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};

const COLOR: Partial<Record<AlertVariant, string>> = {
  info: theme.palette.info.main,
  success: theme.palette.success.main,
  warning: theme.palette.warning.main,
  danger: theme.palette.error.main,
  glass: theme.palette.primary.main,
};

describe.each<AlertVariant>(['info', 'success', 'warning', 'danger', 'glass', 'gradient'])('Given a %s alert', (variant) => {
  const slot = () => slotOf(<Alert variant={variant} icon={<i />} description="Wrong PIN" />);

  it('then its icon sits 2px down and 14px from the words, on the first line', () => {
    expect(slot()).toMatchObject({ paddingTop: '2px', marginRight: '14px', alignSelf: 'flex-start' });
  });

  it('then the slot keeps its colour', () => {
    const { color } = slot();
    expect(color).not.toBe('');
    if (COLOR[variant]) expect(color).toBe(asPainted(COLOR[variant]));
  });

  it('then the icon stays still, although the alert animates in', () => {
    expect(slot().animation).toBe('');
  });
});

describe("Given a glyph in the icon's slot", () => {
  const glyphSize = (icon?: React.ReactNode): string => {
    const { container } = render(<ThemeProvider theme={theme}><Alert variant="warning" icon={icon} description="Wrong PIN" /></ThemeProvider>);
    return getComputedStyle(container.querySelector('svg') as Element).fontSize;
  };

  it("then the alert's own icon is drawn at 22px", () => {
    expect(glyphSize()).toBe('1.375rem');
  });

  it('then an icon the caller sized keeps its size', () => {
    expect(glyphSize(<Warning fontSize="large" />)).toBe('2.1875rem');
  });

  it("then an icon the caller did not size keeps the icon set's own", () => {
    expect(glyphSize(<Warning />)).toBe('1.5rem');
  });
});
