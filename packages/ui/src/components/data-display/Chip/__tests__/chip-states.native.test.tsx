/** Every state a native Chip can take is painted from the shared table (FUT-8232): at rest and held down. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { COLOURS, groundsOf, lowest, SETTINGS, themeAt, within } from './chip-outlined-ink.cases';
import { expectSeenStep, solvedAt, STEP_CASES, STEP_LOOKS } from './chip-press-step.cases';
import { Chip } from '../Chip.native';
import { type ChipLook, chipColours } from '../Chip.paint';
import { Icon } from '../../../../icons/Icon.native';
import { UiProvider } from '../../../../provider/UiProvider.native';

/** A colour as the browser writes it. */
function written(color: string): string {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
}

const LOOKS: readonly Omit<ChipLook, 'color'>[] = [{ variant: 'filled' }, { variant: 'soft' }, { variant: 'outlined' }, { variant: 'outlined', selected: true }];
const nothing = (): void => undefined;

/** Every colour the drawn chip shows, by part. */
const shown = () => ({
  ground: screen.getByTestId('chip').style.backgroundColor,
  words: screen.getByTestId('chip-label').style.color,
  icon: screen.getByText('i').style.color,
  glyph: written(screen.getByTestId('chip-delete').querySelector('[fill]')?.getAttribute('fill') ?? ''),
  border: screen.getByTestId('chip').style.borderTopColor,
});

describe.each(SETTINGS)('a native Chip in every state, %s, words at %s and marks at %s', (mode, text, nonText) => {
  const theme = themeAt(mode, [text, nonText]);

  it.each(COLOURS)('paints %s from the shared table at rest and held down', async (color) => {
    for (const look of LOOKS) {
      const { unmount } = render(
        <UiProvider theme={theme}>
          <Chip label="a" color={color} {...look} icon="i" selectable onPress={nothing} deletable onDelete={nothing} dataTestId="chip" />
        </UiProvider>,
      );
      const told = (state: 'rest' | 'pressed') => {
        const { ground, words, mark } = chipColours(theme, { ...look, color }, state);
        const border = look.variant === 'outlined' ? written(mark) : shown().border;
        return { ground: written(ground ?? 'rgba(0, 0, 0, 0)'), words: written(words), icon: written(mark), glyph: written(mark), border };
      };
      expect(shown(), `${JSON.stringify(look)} at rest`).toEqual(told('rest'));
      fireEvent.mouseDown(screen.getByTestId('chip'), { button: 0 });
      await waitFor(() => expect(shown(), `${JSON.stringify(look)} held down`).toEqual(told('pressed')));
      unmount();
    }
  });

  it.each(COLOURS)("draws an icon component in %s in the chip's icon colour, at rest and held down", async (color) => {
    const iconInk = (): string => written(screen.getByTestId('chip').querySelector('[fill]')?.getAttribute('fill') ?? '');
    for (const look of LOOKS) {
      const pressedIn = vi.fn();
      const { unmount } = render(
        <UiProvider theme={theme}>
          <Chip label="a" color={color} {...look} icon={<Icon name="Cancel" />} onPress={nothing} onPressIn={pressedIn} dataTestId="chip" />
        </UiProvider>,
      );
      const reads = (state: 'rest' | 'pressed'): void => {
        const what = `${JSON.stringify(look)} ${state}`;
        const grounds = groundsOf(theme, screen.getByTestId('chip').style.backgroundColor || undefined);
        expect(lowest(iconInk(), grounds), what).toBeGreaterThanOrEqual(within(theme, nonText, grounds));
        expect(iconInk(), what).toBe(written(chipColours(theme, { ...look, color }, state).mark));
      };
      reads('rest');
      fireEvent.mouseDown(screen.getByTestId('chip'), { button: 0 });
      await waitFor(() => expect(pressedIn).toHaveBeenCalled());
      reads('pressed');
      unmount();
    }
  });
});

describe.each(STEP_CASES)('a held native Chip where the tints are solved: $primary, $mode, words at $text', (setting) => {
  const theme = solvedAt(setting);

  it('moves its ground from the one at rest, and still reads on it', async () => {
    for (const look of STEP_LOOKS) {
      const pressedIn = vi.fn();
      const { unmount } = render(
        <UiProvider theme={theme}>
          <Chip label="a" {...look} icon="i" selectable onPress={nothing} onPressIn={pressedIn} deletable onDelete={nothing} dataTestId="chip" />
        </UiProvider>,
      );
      const drawn = () => {
        const { border, ...rest } = shown();
        return look.variant === 'outlined' ? { ...rest, border } : rest;
      };
      const rest = drawn();
      fireEvent.mouseDown(screen.getByTestId('chip'), { button: 0 });
      await waitFor(() => expect(pressedIn).toHaveBeenCalled());
      expectSeenStep(theme, rest, drawn(), JSON.stringify(look));
      unmount();
    }
  });
});
