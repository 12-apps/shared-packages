import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { STATUS_MARK_SOFT_OPACITY } from './StatusMark.metrics';
import { StatusMark } from './StatusMark.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { blend } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

const ui = createUiTheme();
const draw = (node: React.ReactElement) => render(<UiProvider>{node}</UiProvider>);

/** Through react-native-web: `testID` is `data-testid`, `role` and `aria-*` reach the DOM. */
describe('StatusMark (native)', () => {
  it('is an image named by its label, a 22px circle on the soft ground', () => {
    draw(<StatusMark tone="success" glyph="✓" label="Done" testID="m" />);
    const mark = screen.getByRole('img', { name: 'Done' });
    expect(mark).toHaveTextContent('✓');
    expect(mark).toHaveStyle({
      width: '22px',
      height: '22px',
      backgroundColor: blend(ui.palette.background.paper, ui.palette.success.main, STATUS_MARK_SOFT_OPACITY),
    });
  });

  it('reads error from the danger slot', () => {
    draw(<StatusMark tone="error" glyph="!" label="Missing" testID="m" />);
    expect(screen.getByRole('img', { name: 'Missing' })).toHaveStyle({
      backgroundColor: blend(ui.palette.background.paper, ui.palette.danger.main, STATUS_MARK_SOFT_OPACITY),
    });
  });

  it('is decoration without a label and a solid dot without a glyph', () => {
    draw(<StatusMark tone="warning" dataTestId="dot" />);
    const dot = screen.getByTestId('dot');
    expect(dot).toHaveAttribute('aria-hidden', 'true');
    expect(dot).toBeEmptyDOMElement();
    expect(dot).toHaveStyle({ width: '8px', height: '8px', backgroundColor: ui.palette.warning.main });
  });

  it('draws neutral in the hover wash, and inherit in the secondary ink', () => {
    draw(
      <>
        <StatusMark tone="neutral" glyph="–" testID="n" />
        <StatusMark tone="inherit" testID="i" />
      </>,
    );
    expect(screen.getByTestId('n')).toHaveStyle({ backgroundColor: ui.palette.action.hover });
    expect(screen.getByTestId('i')).toHaveStyle({ backgroundColor: ui.palette.text.secondary });
  });

  it('takes a caller size', () => {
    draw(<StatusMark tone="info" glyph="i" size={30} testID="m" />);
    expect(screen.getByTestId('m')).toHaveStyle({ width: '30px', height: '30px' });
  });
});
