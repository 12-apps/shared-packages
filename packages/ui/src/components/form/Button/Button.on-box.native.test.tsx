/**
 * AN OUTLINED BUTTON ON A PAINTED BOX, native (FUT-8028): its label and its line read on the fill of the Box, at rest
 * and pressed, for a brand paler or deeper than the ones the page's own rules were measured with.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { Button, paintFor } from './Button.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { inkOn } from '../../../tokens/hold-contrast';
import { createUiTheme, type UiThemeOptions } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';

const BRANDS: [string, UiThemeOptions][] = [
  ['a pale brand, light', { palette: { primary: '#93C5FD' } }],
  ['a deep brand, dark', { mode: 'dark', palette: { primary: '#1E3A8A' } }],
];

/** Writes the label as the button writes it while it is held down, on the wash it lays then. */
function PressedLabel() {
  const theme = useUiTheme();
  const { pressed, pressedInk } = paintFor(theme, 'outline', 'primary', theme.palette.primary, false);
  return <span data-testid="pressed" style={{ color: pressedInk, backgroundColor: String(pressed.backgroundColor) }} />;
}

afterEach(cleanup);

describe.each(BRANDS)('%s', (_name, options) => {
  it.each(['primary', 'secondary', 'inverse'] as const)('reads on a Box in %s', (bg) => {
    const ui = createUiTheme(options);
    render(<UiProvider theme={ui}><Box bg={bg} dataTestId="box"><Button variant="outline" color="primary" dataTestId="clear">Clear</Button><PressedLabel /></Box></UiProvider>);
    const ground = getComputedStyle(screen.getByTestId('box')).backgroundColor;

    expect(exactSeen(getComputedStyle(screen.getByText('Clear')).color, ground)).toBeGreaterThanOrEqual(ui.contrast.text);
    expect(exactSeen(getComputedStyle(screen.getByTestId('clear')).borderTopColor, ground)).toBeGreaterThanOrEqual(ui.contrast.nonText);
    const held = getComputedStyle(screen.getByTestId('pressed'));
    expect(exactSeen(held.color, inkOn(held.backgroundColor, ground))).toBeGreaterThanOrEqual(ui.contrast.text);
  });
});
