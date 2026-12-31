/**
 * The gradient `Input` and `Select` share one drawing: a fill clipped inside a border of 2px, a ring over it on the page,
 * and an outline inside a filled `Box`, where the ring would lie behind the paint of the `Box` (FUT-8240).
 */
import { type Theme, ThemeProvider, createTheme } from '@mui/material/styles';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { fieldRadius } from '../../../tokens/field-radius';
import { paintedOver } from '../../../tokens/hold-contrast';
import { rem } from '../../../tokens/relative';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box';
import { wordsAsTyped } from '../../layout/Box/box-colors';
import { Input } from '../Input/Input';
import { INPUT_GRADIENT } from '../Input/Input.metrics';
import { fieldTints } from '../Input/Input.styles';
import { Select } from '../Select/Select';

const FIELDS = {
  Input: <Input variant="gradient" label="Name" defaultValue="Typed" />,
  Select: <Select variant="gradient" label="Name" options={[{ value: 'a', label: 'A' }]} value="a" onChange={() => undefined} />,
};
type Field = keyof typeof FIELDS;
const NAMES = Object.keys(FIELDS) as Field[];

/** What a gradient field writes on its root, by the rest of the selector: `:hover`, `.Mui-focused fieldset`, `::before`. */
type Written = (part: string, property: string) => string;

function draw(field: Field, theme: Theme, bg?: 'primary' | 'success' | 'inverse'): { written: Written; order: string[]; fill: string } {
  const { container, unmount } = render(
    <ThemeProvider theme={theme}>{bg ? <Box bg={bg} dataTestId="fill">{FIELDS[field]}</Box> : FIELDS[field]}</ThemeProvider>,
  );
  const names = Array.from(container.querySelector('.MuiFormControl-root')?.classList ?? []).filter((name) => name.startsWith('css-'));
  const rules = Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
    .flatMap(({ selectorText, style }) => {
      // The Input writes its fill on `.MuiInputBase-root` and its edges on `.MuiOutlinedInput-root`: one element, one weight.
      const [owner, part] = selectorText.split(/ \.Mui(?:InputBase|OutlinedInput)-root(?![\w-])/);
      return part !== undefined && names.some((name) => owner === `.${name}`) ? [{ part, style }] : [];
    });
  const box = container.querySelector('[data-testid="fill"]');
  const fill = box ? (paintedOver([getComputedStyle(box).backgroundColor], [theme.palette.background.paper])[0] ?? '') : '';
  unmount();
  if (rules.length === 0) throw new Error(`no rule of the ${field} was found`);
  const written: Written = (part, property) => rules.filter((rule) => rule.part === part && rule.style.getPropertyValue(property) !== '').at(-1)?.style.getPropertyValue(property) ?? '';
  return { written, order: rules.map(({ part }) => part), fill };
}

const themeOf = (mode: 'light' | 'dark', primary = '#1B263B', text = 4.5): Theme =>
  Object.assign(createTheme(muiThemeOptionsFrom({ ...createUiTheme({ mode, palette: { primary } }), contrast: { text } })), { contrast: { text } });

/** The worker answers the runner between tests; without a turn of its own it is reported as hung. */
afterEach(() => new Promise((done) => setTimeout(done)));

describe.each(NAMES)('a gradient %s', (field) => {
  it.each(['page', 'primary'] as const)('rounds its ring and its outline inside the border, so no fill shows past the corner: %s', (around) => {
    const theme = themeOf('light');
    const { written } = draw(field, theme, around === 'page' ? undefined : around);
    const inside = `calc(${fieldRadius(theme)}px - ${rem(theme, INPUT_GRADIENT.borderWidth)})`;
    expect(written('::before', 'border-radius')).toBe(inside);
    expect(written(' .MuiOutlinedInput-notchedOutline', 'border-radius')).toBe(inside);
  });

  it('changes only the image of its fill under the pointer and focused: the shorthand paints it under the border too', () => {
    const { written } = draw(field, themeOf('light'));
    for (const state of [':hover', '.Mui-focused']) {
      expect(written(state, 'background-image'), state).toContain('linear-gradient');
      expect(written(state, 'background'), state).toBe('');
    }
  });

  it('keeps its ring over the fill on the page, and behind it in a filled Box', () => {
    const theme = themeOf('dark');
    expect(draw(field, theme).written('', 'isolation')).toBe('isolate');
    expect(draw(field, theme, 'primary').written('', 'isolation')).toBe('');
  });
});

const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  [4.5, 7].flatMap((text) =>
    ['#1B263B', '#6366F1', '#F8D7A8', '#00C853', '#EA580C'].flatMap((primary) => (['primary', 'success', 'inverse'] as const).map((bg) => ({ mode, text, primary, bg }))),
  ),
);
const EDGES = { rest: ' fieldset', hover: ':hover fieldset', focused: '.Mui-focused fieldset' } as const;
const STATES = ['rest', 'hover', 'focused'] as const;

describe.each(NAMES)('the edge of a gradient %s inside a filled Box', (field) => {
  it.each(CASES)('stands out on the fill and on the field: $bg, $mode, $primary at $text', ({ mode, text, primary, bg }) => {
    const theme = themeOf(mode, primary, text);
    const { written, fill } = draw(field, theme, bg);
    const inBox = wordsAsTyped(theme, fill);
    const read = (part: string, tints: readonly string[]): number => {
      const edge = written(part, 'border-color');
      if (edge === '') throw new Error(`no edge is written for "${part}"`);
      return Math.min(...[fill, ...paintedOver(tints, [fill])].map((ground) => exactSeen(edge, ground)));
    };
    for (const state of STATES) expect(read(EDGES[state], fieldTints(inBox, 'gradient', state)), state).toBeGreaterThanOrEqual(2.995);
    expect(read('.Mui-error fieldset', STATES.flatMap((state) => fieldTints(inBox, 'gradient', state))), 'error').toBeGreaterThanOrEqual(2.995);
    expect(written('.Mui-focused fieldset', 'border-width')).toBe(rem(theme, 2));
  });
});

it('a disabled gradient Select inside a filled Box does not answer the pointer', () => {
  const { written, order } = draw('Select', themeOf('dark'), 'primary');
  expect(written('.Mui-disabled fieldset', 'border-color')).not.toBe('');
  // The two weigh the same, so the later one wins.
  expect(order.lastIndexOf('.Mui-disabled fieldset')).toBeGreaterThan(order.lastIndexOf(':hover fieldset'));
});
