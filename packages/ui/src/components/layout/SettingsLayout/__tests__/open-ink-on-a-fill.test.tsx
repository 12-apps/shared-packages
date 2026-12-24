import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { describeOpenInkOnAFill, type OpenParts } from './open-ink-on-a-fill.suite';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { UiProvider } from '../../../../provider/UiProvider';
import { decomposeColor } from '../../../../tokens/color';
import { createUiTheme } from '../../../../tokens/theme';
import { createTheme } from '../../../../mui/styles';
import { Box } from '../../Box/Box';
import { Card } from '../../Card/Card';
import { SettingsLayout } from '../SettingsLayout';
import { ACTIVE_ROW_OPACITY, SELECTED_ROW_OPACITY } from '../SettingsLayout.metrics';
import { openInk } from '../SettingsLayout.styles';

describeOpenInkOnAFill('web', { Provider: UiProvider, Box, Card, SettingsLayout } as unknown as OpenParts);

it('the card rail paints its paper from the breakpoint up only, and there the open row keeps the ink of the page', () => {
  const theme = createUiTheme({ mode: 'dark', palette: { primary: '#1E3A8A' } });
  render(
    <UiProvider theme={theme}>
      <Card variant="gradient">
        <SettingsLayout title="ajustes" testIdPrefix="s" railVariant="card" activeItemId="a" groups={[{ id: 'g', label: 'grupo', items: [{ id: 'a', label: 'aberta' }] }]}>tela</SettingsLayout>
      </Card>
    </UiProvider>,
  );
  const row = screen.getByTestId('s-item-a');
  const wide = [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule)
    .flatMap((media) => [...media.cssRules] as CSSStyleRule[])
    .filter((rule) => [...row.classList].some((name) => /^(css|mui)-/.test(name) && rule.selectorText.includes(name)))
    .map((rule) => rule.style.color)
    .filter(Boolean);
  const page = openInk(createTheme(muiThemeOptionsFrom(theme)), [ACTIVE_ROW_OPACITY, SELECTED_ROW_OPACITY]);
  expect(wide.map((color) => decomposeColor(color).values)).toEqual([decomposeColor(page).values]);
  expect(decomposeColor(getComputedStyle(row).color).values).not.toEqual(decomposeColor(page).values);
});
