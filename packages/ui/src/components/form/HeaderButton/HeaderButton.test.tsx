import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { HeaderButton } from './HeaderButton';
import { UiProvider } from '../../../provider/UiProvider';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { inkOn } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box';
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
