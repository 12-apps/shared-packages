/**
 * Inside a filled `Box` the value, the marks and the edge of a `CreatableSelect` read on the fill (FUT-8240):
 * it kept the inks of the page, and dark words lay on a dark fill.
 */
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { drawnColor } from './drawn-color';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { paintedOver } from '../../../tokens/hold-contrast';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box';
import { clearStyles, FreshStyles } from '../../layout/Box/__tests__/FreshStyles';
import { CreatableSelect, type CreatableSelectProps } from '../CreatableSelect';

/** Each case starts on an empty page: a rule left by an earlier one is read again by every later one. */
afterEach(clearStyles);

const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  ['#1B263B', '#6366F1', '#F8D7A8'].flatMap((primary) => (['primary', 'success', 'inverse'] as const).map((bg) => ({ mode, primary, bg }))),
);

/** The edge a browser draws: a rule of the field on its `fieldset` outweighs MUI's own, and jsdom takes the last of all. */
const edgeOf = (fieldset: Element): string =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.selectorText.endsWith(' fieldset') && fieldset.matches(rule.selectorText))
    .reduce((drawn, { style }) => style.getPropertyValue('border-color') || drawn, '');

/** The least ratio of each part of a field drawn in a filled `Box`. */
function readings({ mode, primary, bg }: (typeof CASES)[number], props: Partial<CreatableSelectProps> = {}): Record<string, number> {
  const ui = createUiTheme({ mode, brandPalette: solveBrandPalette({ primary, mode, contrast: { text: 4.5 } }) });
  const { container, unmount } = render(
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(ui))}>
      <Box bg={bg} dataTestId="fill">
        <CreatableSelect options={[{ value: 'a', label: 'A' }]} value="a" onChange={() => undefined} placeholder="Pick" createOptionLabel={(text) => text} noOptionsText="None" {...props} />
      </Box>
    </ThemeProvider>,
    { wrapper: FreshStyles },
  );
  const part = (selector: string): Element => container.querySelector(selector) as Element;
  const [fill = ''] = paintedOver([getComputedStyle(part('[data-testid="fill"]')).backgroundColor], [ui.palette.background.paper]);
  const reads = (selector: string): number => exactSeen(drawnColor(part(selector)), fill);
  const seen = {
    value: reads('input'),
    arrow: reads('.MuiAutocomplete-popupIndicator'),
    clear: reads('.MuiAutocomplete-clearIndicator'),
    edge: exactSeen(edgeOf(part('fieldset')), fill),
  };
  unmount();
  return seen;
}

describe.each(CASES)('a CreatableSelect on $bg, $mode, $primary', (at) => {
  it.each([
    ['at rest', {}],
    ['in error', { error: 'Wrong' }],
  ])('reads every part %s', (_state, props) => {
    const { value, ...marks } = readings(at, props);
    expect(value).toBeGreaterThanOrEqual(4.5);
    for (const [part, ratio] of Object.entries(marks)) expect(ratio, part).toBeGreaterThanOrEqual(3);
  });
});
