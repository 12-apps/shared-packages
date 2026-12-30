/** Every state a web Chip can take is painted from the shared table (FUT-8232): jsdom hovers nothing, so the emitted rules are read. */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { COLOURS, groundsOf, lowest, SETTINGS, themeAt, within } from './chip-outlined-ink.cases';
import { expectSeenStep, solvedAt, STEP_CASES, STEP_LOOKS } from './chip-press-step.cases';
import { Chip } from '../Chip';
import { type ChipLook, chipColours } from '../Chip.paint';
import { inkOn } from '../../../../tokens/hold-contrast';
import { UiProvider } from '../../../../provider/UiProvider';

afterEach(cleanup);

/** The last value emitted for a selector ending in `state` on the chip's own class. */
function emitted(chip: HTMLElement, state: string, property: string): string | undefined {
  const own = [...chip.classList].filter((name) => name.startsWith('css-'));
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]) as CSSStyleRule[];
  return rules
    .filter((rule) => own.some((name) => rule.selectorText?.startsWith(`.${name}`)) && rule.selectorText.endsWith(state))
    .map((rule) => rule.style.getPropertyValue(property))
    .filter(Boolean)
    .at(-1);
}

/** A colour as the browser writes it. */
function written(color: string): string {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
}

const same = (seen: string | undefined, told: string | undefined, what: string): void => {
  expect(seen, what).toBeDefined();
  expect(written(seen ?? ''), what).toBe(written(told ?? 'transparent'));
};

const LOOKS: readonly Omit<ChipLook, 'color'>[] = [{ variant: 'filled' }, { variant: 'soft' }, { variant: 'outlined' }, { variant: 'outlined', selected: true }];
const nothing = (): void => undefined;

describe.each(SETTINGS)('a Chip in every state, %s, words at %s and marks at %s', (mode, text, nonText) => {
  const theme = themeAt(mode, [text, nonText]);

  it.each(COLOURS)('paints %s from the shared table at rest, hovered and focused', (color) => {
    for (const look of LOOKS) {
      const { unmount } = render(
        <UiProvider theme={theme}>
          <Chip label="a" color={color} {...look} icon={<svg />} onClick={nothing} deletable onDelete={nothing} dataTestId="chip" />
        </UiProvider>,
      );
      const chip = screen.getByTestId('chip');
      const [rest, pressed] = (['rest', 'pressed'] as const).map((state) => chipColours(theme, { ...look, color }, state));
      const inFocus = look.variant === 'filled' ? pressed : rest;
      for (const [state, told] of [['.MuiChip-clickable:hover', pressed], ['.Mui-focusVisible', inFocus]] as const) {
        const what = `${JSON.stringify(look)} ${state}`;
        same(emitted(chip, state, 'color'), told?.words, `${what} words`);
        same(emitted(chip, state, 'background-color'), told?.ground, `${what} ground`);
        same(emitted(chip, `${state} .MuiChip-icon`, 'color'), told?.mark, `${what} icon`);
        same(emitted(chip, `${state} .MuiChip-deleteIcon`, 'color'), told?.mark, `${what} delete glyph`);
        if (look.variant === 'outlined') same(emitted(chip, state, 'border-color'), told?.mark, `${what} border`);
      }
      same(getComputedStyle(chip.querySelector('.MuiChip-icon') as Element).color, rest?.mark, `${JSON.stringify(look)} icon at rest`);
      unmount();
    }
  });

  it.each(COLOURS)("draws an avatar's disc in %s with an ink that reads on it", (color) => {
    for (const variant of ['filled', 'soft', 'outlined'] as const) {
      const { unmount } = render(
        <UiProvider theme={theme}>
          <Chip label="a" color={color} variant={variant} avatar={<span>A</span>} dataTestId="chip" />
        </UiProvider>,
      );
      const disc = getComputedStyle(screen.getByTestId('chip').querySelector('.MuiChip-avatar') as Element);
      const told = chipColours(theme, { variant: 'filled', color }, 'pressed');
      same(disc.color, told.words, `${variant} initials`);
      same(disc.backgroundColor, told.ground, `${variant} disc`);
      const discs = groundsOf(theme, getComputedStyle(screen.getByTestId('chip')).backgroundColor).map((under) => inkOn(disc.backgroundColor, under));
      expect(lowest(disc.color, discs), `${variant} initials read`).toBeGreaterThanOrEqual(within(theme, text, discs));
      unmount();
    }
  });
});

describe.each(STEP_CASES)('a hovered Chip where the tints are solved: $primary, $mode, words at $text', (setting) => {
  const theme = solvedAt(setting);

  it('moves its ground from the one at rest, and still reads on it', () => {
    for (const look of STEP_LOOKS) {
      const { unmount } = render(
        <UiProvider theme={theme}>
          <Chip label="a" {...look} icon={<svg />} onClick={nothing} deletable onDelete={nothing} dataTestId="chip" />
        </UiProvider>,
      );
      const chip = screen.getByTestId('chip');
      const hovered = (part: string, property: string): string => emitted(chip, `.MuiChip-clickable:hover${part}`, property) ?? 'not emitted';
      const { backgroundColor, color } = getComputedStyle(chip);
      const glyph = hovered(' .MuiChip-deleteIcon', 'color');
      const rest = { ground: backgroundColor, words: color, icon: color, glyph: color };
      const pressed = { ground: hovered('', 'background-color'), words: hovered('', 'color'), icon: hovered(' .MuiChip-icon', 'color'), glyph };
      expectSeenStep(theme, rest, look.variant === 'outlined' ? { ...pressed, border: hovered('', 'border-color') } : pressed, JSON.stringify(look));
      unmount();
    }
  });
});
