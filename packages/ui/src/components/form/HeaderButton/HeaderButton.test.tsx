import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { HeaderButton } from './HeaderButton';
import { UiProvider } from '../../../provider/UiProvider';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { inkOn } from '../../../tokens/hold-contrast';
import { onGrounds, solidRole } from '../../../tokens/palette-role';
import { createUiTheme, type UiThemeOptions } from '../../../tokens/theme';
import { type Theme, useTheme } from '../../../mui/styles';
import { Box } from '../../layout/Box/Box';
import { Card } from '../../layout/Card/Card';
import { Text } from '../../typography/Text/Text';

const icon = <span data-testid="glyph">g</span>;

describe('HeaderButton', () => {
  it('is named by its text and draws the icon and the label', () => {
    render(<HeaderButton text="Voltar" icon={icon} dataTestId="back" />);

    const button = screen.getByRole('button', { name: 'Voltar' });
    expect(button).toBe(screen.getByTestId('back'));
    expect(screen.getByTestId('glyph')).toBeInTheDocument();
    expect(screen.getByText('Voltar')).toBeInTheDocument();
  });

  it('presses, and does not when disabled', () => {
    const onClick = vi.fn();
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(<HeaderButton text="Voltar" icon={icon} onClick={onClick} disabled />);
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('defaults to a contained primary button and takes another', () => {
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} />);
    expect(screen.getByRole('button')).toHaveClass('MuiButton-contained', 'MuiButton-colorPrimary');

    rerender(<HeaderButton text="Voltar" icon={icon} variant="text" color="inherit" />);
    expect(screen.getByRole('button')).toHaveClass('MuiButton-text', 'MuiButton-colorInherit');
  });
});

describe('a glyph in the fill ink, in a disabled button on a filled Box', () => {
  const theme = createUiTheme();
  const { primary, action } = theme.palette;
  const typed = primary.declared?.main ?? primary.main;

  it("reads on the button's wash as the ink typed for that fill does", () => {
    render(
      <UiProvider theme={theme}>
        <Box bg="primary">
          <HeaderButton
            text="New"
            disabled
            icon={
              <Text color="primary" ink="onFill">
                +
              </Text>
            }
          />
        </Box>
      </UiProvider>,
    );
    const wash = inkOn(action.disabledBackground, typed);
    const ink = getComputedStyle(screen.getByText('+')).color;
    expect(exactSeen(ink, wash)).toBeGreaterThanOrEqual(Math.min(theme.contrast.text, exactSeen('#ffffff', wash)));
  });
});

const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['light at 7', { contrast: { text: 7 } }],
  ['dark at 7', { mode: 'dark', contrast: { text: 7 } }],
];
const SURFACES: [string, (held: React.ReactNode) => React.JSX.Element][] = [
  ['a gradient Card', (held) => <Card variant="gradient" interactive>{held}</Card>],
  ['a Box filled with the brand', (held) => <Box bg="primary">{held}</Box>],
];
const MUI_ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'error'] as const;
const HOUSE_ROLES = { primary: 'primary', secondary: 'primary', success: 'success', warning: 'warning', info: 'info', error: 'danger' } as const;

describe.each(THEMES)('a glyph in the fill ink, in a filled button, %s', (_name, options) => {
  const ui = createUiTheme(options);
  const glyph = (role: (typeof MUI_ROLES)[number], text: string): React.JSX.Element => <Text color={HOUSE_ROLES[role]} ink="onFill">{text}</Text>;

  it.each(SURFACES)("reads on the button's own fill, at rest and hovered, on %s", (_surface, on) => {
    const seen: Theme[] = [];
    const Read = (): null => {
      seen.push(useTheme());
      return null;
    };
    for (const role of MUI_ROLES) {
      const { unmount } = render(
        <UiProvider theme={ui}>
          {on(<><Read /><HeaderButton text="New" color={role} icon={glyph(role, '+')} endIcon={glyph(role, 'v')} /></>)}
        </UiProvider>,
      );
      const held = onGrounds(seen.at(-1)!);
      const { main, hover } = solidRole(held, held.palette[role]);
      expect(getComputedStyle(screen.getByRole('button')).getPropertyValue('--variant-containedBg')).toBe(main);
      for (const mark of ['+', 'v']) {
        const ink = getComputedStyle(screen.getByText(mark)).color;
        expect(Math.min(exactSeen(ink, main), exactSeen(ink, hover)), `${role} ${mark}`).toBeGreaterThanOrEqual(ui.contrast.text);
      }
      unmount();
    }
  });
});
