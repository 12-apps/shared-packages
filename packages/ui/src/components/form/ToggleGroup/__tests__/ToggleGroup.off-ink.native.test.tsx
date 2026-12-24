/**
 * THE CHOSEN PART STAYS READABLE WHILE IT IS OFF (FUT-7809).
 *
 * Native drew it in `text.disabled` on the full fill, 2.0:1 by day and 1.8:1 by
 * night, where the web keeps the fill's own ink: a form held while a photo is
 * sent hid what the person had chosen.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import Svg from 'react-native-svg';
import { describe, expect, it } from 'vitest';

import { css, drawnContrast, OFF_LOOKS, OFF_WAYS, READABLE } from './off-pairs';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { createUiTheme } from '../../../../tokens/theme';
import { ToggleGroup } from '../ToggleGroup.native';

describe.each(['light', 'dark'] as const)('a chosen part that is off, %s theme', (mode) => {
  const theme = createUiTheme({ mode });
  const { background, action, text } = theme.palette;

  describe.each(OFF_WAYS)('%s', (_way, off) => {
    it.each(OFF_LOOKS)('%s: the web\'s ink on its ground, readable', (_look, props, pairOf) => {
      render(
        <UiProvider theme={theme}>
          <ToggleGroup variant="exclusive" value="kg" {...props} {...off} options={[...off.options]} />
        </UiProvider>,
      );
      const ground = screen.getByTestId('toggle-group-item-kg').style.backgroundColor;
      const ink = screen.getByText('Por kg').style.color;
      const pair = pairOf(theme.palette);
      expect({ ink, ground }).toEqual({ ink: css(pair.ink), ground: css(pair.ground ?? action.selected) });
      expect(drawnContrast(ink, ground, background.paper)).toBeGreaterThanOrEqual(READABLE);
    });
  });

  it.each(['fill', 'quiet'] as const)('%s: its icon keeps the ink of its label', (selection) => {
    const options = [{ value: 'kg', label: 'Por kg', icon: <Svg testID="icon" stroke="currentColor" /> }];
    render(
      <UiProvider theme={theme}>
        <ToggleGroup disabled selection={selection} value="kg" options={options} />
      </UiProvider>,
    );
    const inherited = window.getComputedStyle(screen.getByTestId('icon').parentElement as Element).color;
    expect(inherited).toBe(window.getComputedStyle(screen.getByText('Por kg')).color);
  });

  it('an unchosen part that is off keeps the disabled ink', () => {
    render(
      <UiProvider theme={theme}>
        <ToggleGroup disabled value="kg" options={[...OFF_WAYS[1][1].options]} />
      </UiProvider>,
    );
    expect(screen.getByText('Por unidade').style.color).toBe(css(text.disabled));
  });
});
