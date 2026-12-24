/**
 * WHAT A FOCUSED NATIVE `Input` DRAWS (FUT-8116).
 *
 * - No browser ring: on react-native-web the focused `TextInput` drew the
 *   browser's `auto` outline inside the box, on top of the box's own focus mark.
 * - `glass` and `gradient` in error or warning showed no focus at all: their
 *   edge kept the tone's `.main` shade at one width. Focused, they now draw the
 *   tone's `.dark` shade, walked to clear 3:1 on both sides of the edge, and
 *   both thicken (`glass` 1px to 2px, `gradient` 2px to 3px) while the inset
 *   gives the pixel back, so the box keeps its size: a shade of the same hue
 *   is at most 1.35:1 against the resting one, so width is the mark.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Input } from './Input.native';
import { INPUT_BORDER, INPUT_GRADIENT } from './Input.metrics';
import { UiProvider } from '../../../provider/UiProvider.native';
import { blend, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

const theme = createUiTheme();
const fieldOf = (testId: string): HTMLElement => screen.getByTestId(testId).parentElement as HTMLElement;
const px = (value: string): number => Number.parseFloat(value || '0');

/** The box's outer height minus its content: top and bottom border plus padding, value included. */
function edgeAndInset(testId: string): { vertical: number; horizontal: number } {
  const box = fieldOf(testId).style;
  const value = screen.getByTestId(testId).style;
  return {
    vertical: px(box.borderTopWidth) + px(box.borderBottomWidth) + px(value.paddingTop) + px(value.paddingBottom),
    horizontal: px(box.borderLeftWidth) + px(box.borderRightWidth) + px(box.paddingLeft) + px(box.paddingRight),
  };
}

describe('a focused native Input draws no browser outline', () => {
  it.each(['outlined', 'filled', 'underline', 'glass', 'gradient'] as const)(
    'names a solid zero-width outline on the %s value, resting and focused',
    async (variant) => {
      render(<Input dataTestId="v" variant={variant} />);
      const value = screen.getByTestId('v');
      expect(value).toHaveStyle({ outlineStyle: 'solid', outlineWidth: '0px' });
      fireEvent.focusIn(value);
      await waitFor(() => expect(value).toHaveStyle({ outlineStyle: 'solid', outlineWidth: '0px' }));
    },
  );
});

describe('glass and gradient mark focus in a tone', () => {
  // Light gradient warning is not here: its `.dark` is walked (below).
  it.each([
    ['glass', 'error', theme.palette.danger],
    ['glass', 'warning', theme.palette.warning],
    ['gradient', 'error', theme.palette.danger],
  ] as const)('%s in %s: .main at rest, .dark focused', async (variant, tone, shades) => {
    const toneProps = tone === 'error' ? { error: true } : { tone: 'warning' as const };
    render(<Input dataTestId="t" variant={variant} {...toneProps} />);
    expect(fieldOf('t')).toHaveStyle({ borderTopColor: shades.main });

    fireEvent.focusIn(screen.getByTestId('t'));
    await waitFor(() => expect(fieldOf('t')).toHaveStyle({ borderTopColor: shades.dark }));

    fireEvent.focusOut(screen.getByTestId('t'));
    await waitFor(() => expect(fieldOf('t')).toHaveStyle({ borderTopColor: shades.main }));
  });

  it('keeps outlined in a tone on the .main shade, thickened, when focused', async () => {
    render(<Input dataTestId="o" variant="outlined" error />);
    fireEvent.focusIn(screen.getByTestId('o'));
    await waitFor(() => expect(fieldOf('o').style.borderTopWidth).toBe(`${INPUT_BORDER.focused}px`));
    expect(fieldOf('o')).toHaveStyle({ borderTopColor: theme.palette.danger.main });
  });

  it('thickens glass from 1px to 2px on focus, in a tone or not', async () => {
    render(
      <>
        <Input dataTestId="plain" variant="glass" />
        <Input dataTestId="err" variant="glass" error />
      </>,
    );
    for (const id of ['plain', 'err']) {
      expect(fieldOf(id).style.borderTopWidth).toBe(`${INPUT_BORDER.rest}px`);
      fireEvent.focusIn(screen.getByTestId(id));
      await waitFor(() => expect(fieldOf(id).style.borderTopWidth).toBe(`${INPUT_BORDER.focused}px`));
    }
  });

  it.each(['glass', 'gradient', 'outlined'] as const)('keeps the %s box the same size when focused', async (variant) => {
    render(<Input dataTestId="s" variant={variant} error />);
    const rest = edgeAndInset('s');
    const restEdge = `${fieldOf('s').style.borderTopWidth} ${fieldOf('s').style.borderTopColor}`;
    fireEvent.focusIn(screen.getByTestId('s'));
    // Each of these variants draws focus on its edge (width, shade or both): wait for it.
    await waitFor(() => expect(`${fieldOf('s').style.borderTopWidth} ${fieldOf('s').style.borderTopColor}`).not.toBe(restEdge));
    expect(edgeAndInset('s')).toEqual(rest);
  });

  it('thickens gradient from 2px to 3px on focus, and back on blur', async () => {
    render(<Input dataTestId="g" variant="gradient" tone="warning" />);
    expect(fieldOf('g').style.borderTopWidth).toBe(`${INPUT_GRADIENT.borderWidth}px`);
    fireEvent.focusIn(screen.getByTestId('g'));
    await waitFor(() => expect(fieldOf('g').style.borderTopWidth).toBe(`${INPUT_GRADIENT.focusedBorderWidth}px`));
    fireEvent.focusOut(screen.getByTestId('g'));
    await waitFor(() => expect(fieldOf('g').style.borderTopWidth).toBe(`${INPUT_GRADIENT.borderWidth}px`));
  });
});

/**
 * F11 and F12 of the round-1 review: a toned gradient field focused showed 0
 * changed pixels against rest (shade vs shade 1.13:1 to 1.35:1), and light
 * warning's focused edge was 2.93:1 on its own wash, dark danger's 2.81:1.
 */
describe('a focused toned gradient differs from rest and clears 3:1 on its wash', () => {
  it.each([
    ['light', 'error'],
    ['light', 'warning'],
    ['dark', 'error'],
    ['dark', 'warning'],
  ] as const)('%s %s', async (mode, tone) => {
    const modeTheme = createUiTheme({ mode });
    const paper = modeTheme.palette.background.paper;
    const wash = blend(paper, modeTheme.palette.primary.main, INPUT_GRADIENT.fill.focused);
    const toneProps = tone === 'error' ? { error: true } : { tone: 'warning' as const };
    render(
      <UiProvider theme={modeTheme}>
        <Input dataTestId="m" variant="gradient" {...toneProps} />
      </UiProvider>,
    );
    const rest = px(fieldOf('m').style.borderTopWidth);

    fireEvent.focusIn(screen.getByTestId('m'));
    await waitFor(() => expect(px(fieldOf('m').style.borderTopWidth)).toBeGreaterThan(rest));
    const edge = fieldOf('m').style.borderTopColor;
    expect(getContrastRatio(edge, wash)).toBeGreaterThanOrEqual(3);
    expect(getContrastRatio(edge, paper)).toBeGreaterThanOrEqual(3);
  });
});
