import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Icon } from './Icon.native';
import { InkedIcon } from './InkedIcon.native';
import { UiProvider } from '../provider/UiProvider.native';
import { createUiTheme } from '../tokens/theme';

const theme = createUiTheme({ mode: 'light' });
const fillOf = (icon: React.ReactElement): string | null | undefined => {
  render(<UiProvider theme={theme}>{icon}</UiProvider>);
  return screen.getByTestId('icon-Info').querySelector('path')?.getAttribute('fill');
};

describe('InkedIcon (native)', () => {
  it("gives the house Icon with no colour of its own the role's main", () => {
    expect(fillOf(<InkedIcon color="success"><Icon name="Info" /></InkedIcon>)).toBe(theme.palette.success.main);
  });

  it("draws the theme's disabled ink when the control is off", () => {
    expect(fillOf(<InkedIcon color="success" disabled><Icon name="Info" /></InkedIcon>)).toBe(theme.palette.text.disabled);
  });

  it('leaves an icon with its own colour', () => {
    expect(fillOf(<InkedIcon color="success"><Icon name="Info" color="danger" /></InkedIcon>)).toBe(theme.palette.danger.main);
  });
});
