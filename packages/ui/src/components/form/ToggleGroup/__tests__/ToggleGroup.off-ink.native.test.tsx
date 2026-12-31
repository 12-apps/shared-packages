/**
 * THE CHOSEN PART STAYS READABLE WHILE IT IS OFF (FUT-7809).
 *
 * Native drew it in `text.disabled` on the full fill, 2.0:1 by day and 1.8:1 by
 * night: a form held while a photo is sent hid what the person had chosen. It
 * takes the disabled ink calculated on its own ground, as the web does.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { css, contrastRange, OFF_LOOKS, OFF_WAYS } from './off-pairs';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { createUiTheme } from '../../../../tokens/theme';
import { ToggleGroup } from '../ToggleGroup.native';

describe.each(['light', 'dark'] as const)('a chosen part that is off, %s theme', (mode) => {
  const theme = createUiTheme({ mode });
  const { background, action } = theme.palette;

  describe.each(OFF_WAYS)('%s', (_way, off) => {
    it.each(OFF_LOOKS)('%s: the disabled ink on the web\'s ground', (_look, props, groundOf) => {
      render(
        <UiProvider theme={theme}>
          <ToggleGroup variant="exclusive" value="kg" {...props} {...off} options={[...off.options]} />
        </UiProvider>,
      );
      const ground = screen.getByTestId('toggle-group-item-kg').style.backgroundColor;
      const ink = screen.getByText('Por kg').style.color;
      expect(ground).toBe(css(groundOf(theme.palette) ?? action.selected));
      contrastRange(ink, ground, background.default);
    });
  });

  it('an unchosen part that is off keeps the disabled ink', () => {
    render(
      <UiProvider theme={theme}>
        <ToggleGroup disabled value="kg" options={[...OFF_WAYS[1][1].options]} />
      </UiProvider>,
    );
    contrastRange(screen.getByText('Por unidade').style.color, 'rgba(0, 0, 0, 0)', background.default);
  });
});
