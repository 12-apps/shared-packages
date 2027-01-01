/**
 * Every word of a field inside a filled `Box` reads on the fill it lies on, through the tint its variant paints there
 * (FUT-8240): the `Box` hands every ink down as the theme typed it, so on a brand's fill the value and the resting label
 * were the page's.
 */
import { createTheme, ThemeProvider, useTheme, type Theme } from '@mui/material/styles/index.js';
import { render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { decomposeColor } from '../../../../tokens/color';
import { labelOnPaint } from '../../../../tokens/painted-ground';
import { roleWord } from '../../../../tokens/role-paint';
import { createUiTheme } from '../../../../tokens/theme';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { heldOnFill, wordHere } from '../../../../tokens/words-on-fill';
import { Box } from '../../../layout/Box/Box';
import { clearStyles, FreshStyles } from '../../../layout/Box/__tests__/FreshStyles';
import { wordsAsTyped } from '../../../layout/Box/box-colors';
import { drawnColor } from '../../__tests__/drawn-color';
import { Select } from '../../Select/Select';
import { Input } from '../Input';
import { fieldPaints, fieldTints } from '../Input.styles';

/** Each case starts on an empty page: a rule left by an earlier one is read again by every later one. */
afterEach(clearStyles);

/** The worker answers the runner between tests; without a turn of its own it is reported as hung. */
afterEach(() => new Promise((done) => setTimeout(done)));

/** `tint` laid over an opaque `fill`, the way a browser does. */
const laid = (tint: string, fill: string): string => {
  const [top, under] = [decomposeColor(tint).values, decomposeColor(fill).values];
  const share = top[3] ?? 1;
  return `rgb(${[0, 1, 2].map((i) => (top[i] ?? 0) * share + (under[i] ?? 0) * (1 - share)).join(', ')})`;
};

const VARIANTS = ['outlined', 'filled', 'glass', 'gradient', 'underline'] as const;
const themeOf = (mode: 'light' | 'dark', text: number) =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ brandPalette: solveBrandPalette({ primary: '#6366F1', mode, contrast: { text } }) })));

/** The most any ink reaches on `ground`: a brand's fill stays as typed, and a middle one leaves no room for 7. */
const best = (ground: string): number => Math.max(exactSeen('#000', ground), exactSeen('#fff', ground));

/** The theme a part finds inside the filled `Box`. */
const onFill = (theme: Theme): Theme =>
  renderHook(() => useTheme(), {
    wrapper: ({ children }) => <ThemeProvider theme={theme}><Box bg="primary">{children}</Box></ThemeProvider>,
  }).result.current;

describe.each([['light', 4.5], ['light', 7], ['dark', 4.5], ['dark', 7]] as const)('in %s at %s', (mode, text) => {
  const theme = themeOf(mode, text);
  const fill = theme.palette.primary.main;
  const inBox = (field: React.ReactElement) => render(<ThemeProvider theme={theme}><Box bg="primary">{field}</Box></ThemeProvider>, { wrapper: FreshStyles });
  const holds = (word: HTMLElement, ground: string): void => expect(exactSeen(drawnColor(word), ground)).toBeGreaterThanOrEqual(Math.min(text, best(ground)));
  /** Two grounds can be too far apart for one ink: none may then read under the number and under the ink the theme typed. */
  const keeps = (word: HTMLElement, typed: string, ground: string): void =>
    expect(exactSeen(drawnColor(word), ground)).toBeGreaterThanOrEqual(Math.min(text, exactSeen(typed, ground)) - 0.005);

  it.each(VARIANTS)('reads the value, prefix, label and hint of the %s field', (variant) => {
    inBox(<Input variant={variant} label="Street" helperText="Hint" defaultValue="Elm" startAdornment="No." />);
    const painted = (['rest', 'hover', 'focused'] as const).flatMap((state) => fieldTints(onFill(theme), variant, state)).map((tint) => laid(tint, fill));
    const { primary, secondary } = theme.palette.text;
    for (const ground of painted.length > 0 ? painted : [fill]) {
      keeps(screen.getByLabelText('Street'), primary, ground);
      keeps(screen.getByText('No.'), secondary, ground);
    }
    for (const half of [fill, ...painted]) keeps(screen.getByText('Street', { selector: 'label' }), secondary, half);
    holds(screen.getByText('Hint'), fill);
  });

  it('reads the value, label and hint of a Select', () => {
    inBox(<Select label="Street" helperText="Hint" value="a" options={[{ value: 'a', label: 'Elm' }]} />);
    holds(screen.getByRole('combobox'), fill);
    holds(screen.getByText('Street', { selector: 'label' }), fill);
    holds(screen.getByText('Hint'), fill);
  });

  it.each(['default', 'glass', 'gradient'] as const)('draws the arrow of a %s Select, a menu or a search box, so it stands out', (variant) => {
    const options = [{ value: 'a', label: 'Elm' }];
    const { container } = inBox(<><Select variant={variant} label="Menu" options={options} /><Select searchable variant={variant} label="Search" options={options} /></>);
    const tints = fieldPaints(onFill(theme), variant === 'default' ? undefined : variant).flat().map((tint) => laid(tint, fill));
    const arrows = [...container.querySelectorAll<HTMLElement>('.MuiSelect-icon, .MuiAutocomplete-popupIndicator')];
    expect(arrows).toHaveLength(2);
    for (const arrow of arrows) for (const ground of tints.length > 0 ? tints : [fill]) expect(exactSeen(drawnColor(arrow), ground)).toBeGreaterThanOrEqual(2.995);
  });
});

/** The label lies half on the fill and half on the tint: an opaque tint would ask one ink to read on two far colours. */
describe.each(['#6366F1', '#C0392B', '#1B263B'])('the resting label of a field in a filled Box, brand %s', (primary) => {
  it.each(VARIANTS)('reads on its worse half no lower than an ink held on the fill alone, %s', (variant) => {
    for (const mode of ['light', 'dark'] as const) {
      const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ brandPalette: solveBrandPalette({ primary, secondary: '#0F766E', mode, contrast: { text: 4.5 } }) })));
      const { error, success, text } = theme.palette;
      for (const fill of [error.main, success.main, text.primary]) {
        const inBox = wordsAsTyped(theme, fill);
        const tints = (['rest', 'hover', 'focused'] as const).flatMap((state) => fieldTints(inBox, variant, state));
        for (const tint of tints) expect(decomposeColor(tint).values[3], tint).toBeLessThan(1);
        const halves = [fill, ...tints.map((tint) => laid(tint, fill))];
        const worse = (ink: string): number => Math.min(...halves.map((half) => exactSeen(ink, half)));
        const label = labelOnPaint(inBox, inBox.palette.text.secondary, fieldPaints(inBox, variant));
        expect(worse(label), `${mode} on ${fill}`).toBeGreaterThanOrEqual(Math.min(4.5, worse(wordHere(inBox, 'secondary'))) - 0.01);
      }
    }
  });
});

it('leaves a disabled field to MUI, and lets the tones win', () => {
  const theme = themeOf('dark', 4.5);
  const show = (field: React.ReactElement) => <ThemeProvider theme={theme}><Box bg="primary">{field}</Box></ThemeProvider>;
  const { rerender } = render(show(<Input label="Street" defaultValue="Elm" disabled />), { wrapper: FreshStyles });
  const plain = drawnColor(screen.getByText('Street', { selector: 'label' }));
  rerender(show(<Input label="Street" defaultValue="Elm" />));
  const quiet = drawnColor(screen.getByText('Street', { selector: 'label' }));
  expect(quiet).not.toBe(plain);
  const filled = onFill(theme);
  for (const [field, role] of [
    [<Input key="e" label="Street" defaultValue="Elm" error />, 'error'],
    [<Input key="w" label="Street" defaultValue="Elm" tone="warning" />, 'warning'],
  ] as const) {
    rerender(show(field));
    const fill = theme.palette.primary.main;
    expect(exactSeen(drawnColor(screen.getByText('Street', { selector: 'label' })), fill)).toBeCloseTo(exactSeen(heldOnFill(filled, roleWord(filled.palette[role])), fill), 1);
  }
});

/** A `floating` label lifts onto the page's paper, so the fill around is no longer under it. */
it.each(['light', 'dark'] as const)('writes a lifted floating label on its own paper in %s', (mode) => {
  const theme = themeOf(mode, 4.5);
  const { paper } = theme.palette.background;
  const show = (field: React.ReactElement) => <ThemeProvider theme={theme}><Box bg="primary">{field}</Box></ThemeProvider>;
  const label = () => drawnColor(screen.getByText('Street', { selector: 'label' }));
  const { rerender } = render(show(<Input floating label="Street" defaultValue="Elm" />), { wrapper: FreshStyles });
  expect(exactSeen(label(), paper)).toBeGreaterThanOrEqual(4.5);
  rerender(show(<Input floating key="e" label="Street" defaultValue="Elm" error />));
  expect(exactSeen(label(), paper)).toBeGreaterThanOrEqual(4.5);
  rerender(show(<Input floating key="w" label="Street" defaultValue="Elm" tone="warning" />));
  expect(exactSeen(label(), paper)).toBeGreaterThanOrEqual(4.5);
  rerender(show(<Input floating key="f" label="Street" autoFocus />));
  expect(exactSeen(label(), paper)).toBeGreaterThanOrEqual(4.5);
});
