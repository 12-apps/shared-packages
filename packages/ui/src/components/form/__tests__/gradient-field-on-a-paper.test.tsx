/**
 * On a paper (a dialog, a card) the ring of a gradient field lies behind the paper, as it did before the field became a
 * stacking context, and the field is edged by its outline, which the floating label opens. Over the fill the ring would
 * run through the label. A drawer is a stacking context itself, so there the ring shows, as on the page (FUT-8240).
 */
import { type Theme, ThemeProvider, createTheme } from '@mui/material/styles';
import { fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { paintedOver } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { Card } from '../../layout/Card/Card';
import { Dialog } from '../../feedback/Dialog/Dialog';
import { Drawer } from '../../layout/Drawer/Drawer';
import { Input } from '../Input/Input';
import { fieldTints } from '../Input/Input.styles';
import { Select } from '../Select/Select';

import { drawnColor, drawnValue } from './drawn-color';

const themeOf = (mode: 'light' | 'dark', text = 4.5): Theme => {
  const contrast = { text };
  const brandPalette = solveBrandPalette({ primary: '#1B263B', secondary: '#0F766E', mode, contrast });
  return Object.assign(createTheme(muiThemeOptionsFrom({ ...createUiTheme({ brandPalette }), contrast })), { contrast });
};

const FIELDS = {
  Input: (state = {}) => <Input variant="gradient" label="Name" defaultValue="Typed" {...state} />,
  Select: (state = {}) => <Select variant="gradient" label="Name" options={[{ value: 'a', label: 'A' }]} value="a" onChange={() => undefined} {...state} />,
};
const NAMES = ['Input', 'Select'] as const;
const PAPERS = {
  dialog: (field: React.ReactElement) => <Dialog open>{field}</Dialog>,
  card: (field: React.ReactElement) => <Card>{field}</Card>,
};
const part = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`nothing matches ${selector}`);
  return found;
};
const root = (): HTMLElement => part('.MuiOutlinedInput-root');
const outline = (): string | undefined => drawnValue(part('.MuiOutlinedInput-notchedOutline'), 'border-style');

/** The label on the lowest of what it stands on: the paper, the field's tint, and the ring when the field lays it over them. */
function labelReads(theme: Theme, state: 'rest' | 'focused'): number {
  const { primary, background } = theme.palette;
  const ring = drawnValue(root(), 'isolation') === 'isolate' ? [state === 'focused' ? primary.dark : primary.main] : [];
  const ink = drawnColor(part('.MuiInputLabel-root'));
  return Math.min(...[background.paper, ...paintedOver(fieldTints(theme, 'gradient', state), [background.paper]), ...ring].map((ground) => exactSeen(ink, ground)));
}

/** The worker answers the runner between tests; without a turn of its own it is reported as hung. */
afterEach(() => new Promise((done) => setTimeout(done)));

describe.each(NAMES)('a gradient %s on a paper', (field) => {
  const cases = (['dialog', 'card'] as const).flatMap((paper) => (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].map((text) => ({ paper, mode, text }))));

  it.each(cases)('keeps its floating label readable at rest, typed in and focused: $paper, $mode, $text', ({ paper, mode, text }) => {
    const theme = themeOf(mode, text);
    render(<ThemeProvider theme={theme}>{PAPERS[paper](FIELDS[field]())}</ThemeProvider>);
    expect(labelReads(theme, 'rest'), 'typed in').toBeGreaterThanOrEqual(4.5);
    fireEvent.focus(part(field === 'Input' ? 'input' : '[role="combobox"]'));
    expect(root().classList).toContain('Mui-focused');
    expect(labelReads(theme, 'focused'), 'focused').toBeGreaterThanOrEqual(4.5);
  });

  it.each(cases)('keeps its label readable in error: $paper, $mode, $text', ({ paper, mode, text }) => {
    const theme = themeOf(mode, text);
    render(<ThemeProvider theme={theme}>{PAPERS[paper](FIELDS[field]({ error: true }))}</ThemeProvider>);
    expect(Math.min(labelReads(theme, 'rest'), labelReads(theme, 'focused'))).toBeGreaterThanOrEqual(text - 0.005);
  });

  it.each(['dialog', 'card'] as const)('is edged by its outline, since the ring is unseen: %s', (paper) => {
    render(<ThemeProvider theme={themeOf('dark')}>{PAPERS[paper](FIELDS[field]())}</ThemeProvider>);
    expect(outline()).toBe('solid');
  });

  it('keeps its ring in a drawer, as on the page', () => {
    render(
      <ThemeProvider theme={themeOf('light')}>
        <Drawer open onClose={() => undefined}>
          {FIELDS[field]()}
        </Drawer>
      </ThemeProvider>,
    );
    expect(drawnValue(root(), 'isolation')).toBe('isolate');
  });
});

it('a disabled gradient Select on a paper keeps no outline', () => {
  render(<ThemeProvider theme={themeOf('light')}>{PAPERS.dialog(FIELDS.Select({ disabled: true }))}</ThemeProvider>);
  expect(outline()).toBe('none');
});
