/**
 * WHAT A WEB CONTROL READS AT WHILE IT IS HELD OR HAS THE KEYBOARD'S FOCUS, WITH THE RIPPLE MUI PAINTS THEN.
 *
 * `readsEverywhere` reads the rules of a state, and a ripple is no rule of the word's: it is a layer of the word's own ink
 * at 30% that MUI lays over the whole control. Here it is laid, under the words or over them as the sheet says.
 */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { type Draws, SETTINGS, type Setting } from './contrast-grid';
import { webShell } from './contrast-shell';
import { pageIn, type Reading, readingsUnder, type State } from './painted-words';
import { exactSeen } from '../../tokens/__tests__/measure';
import { inkOn, laidOver } from '../../tokens/hold-contrast';

/** `rippleVisible`'s opacity in MUI's TouchRipple. */
const RIPPLE_OPACITY = 0.3;
const PLACES = ['page', 'filled Box', 'tinted Box', 'danger Box'] as const;
const PRESSED: readonly State[] = ['hover', 'active', 'held'];

const added = (parent: Element, className: string): Element => {
  const span = document.createElement('span');
  span.className = className;
  parent.append(span);
  return span;
};

/** One press of `control`, as MUI draws it: it mounts the layer at the first touch, and jsdom lets no ripple spread. */
const press = (control: Element): Element =>
  added(control.querySelector('.MuiTouchRipple-root') ?? added(control, 'MuiTouchRipple-root'), 'MuiTouchRipple-ripple');

/** What a word reads at with a ripple of `wash` on its ground, and over the word too where it is not laid `under` it. */
const rippled = ({ ink, grounds }: Reading, wash: string, under: boolean): number =>
  Math.min(
    ...grounds.map((ground) => {
      const veil = (color: string): string => laidOver(color, inkOn(wash, ground), RIPPLE_OPACITY);
      const word = inkOn(ink, ground);
      return exactSeen(under ? word : veil(word), veil(ground));
    }),
  );

type Painted = ReturnType<typeof pageIn>;

/** The words of `control` the `ripple` takes under the number, each held to no more than it reads at without one. */
const lowered = (control: Element, ripple: Element | null, painted: Painted, { theme, text, nonText }: Setting): string[] => {
  const wash = ripple && painted.inherited(ripple, 'color');
  if (!wash || wash === 'transparent') return [];
  const under = painted.stated(ripple.parentElement ?? control, 'z-index') === '-1';
  const page = { ground: theme.palette.background.default, ink: theme.palette.text.primary };
  return readingsUnder(control, page, painted).flatMap((one) => {
    const reads = rippled(one, wash, under);
    return reads < Math.min(one.mark ? nonText : text, one.ratio) - 0.005 ? [`"${one.words}" ${reads.toFixed(2)}, and ${one.ratio.toFixed(2)} with no ripple`] : [];
  });
};

/** Through the prototype: the flakiness lint crashes on `act(() => x.focus())`. */
const focusOn = async (control: Element): Promise<void> => {
  await act(async () => HTMLElement.prototype.focus.call(control));
};

/** No press and no focus takes a word or a glyph of `draws` under the theme's number, and the focus rings the control. */
export const readsWhileHeld = (draws: Draws): void => {
  afterEach(cleanup);
  describe.each(SETTINGS)('$name', (setting) => {
    const controls = (place: string): [string, Element][] => {
      render(webShell.wrap(setting.theme, webShell.places[place]?.(Object.entries(draws).map(([name, element]) => <div key={name} data-held={name}>{element}</div>))));
      return [...document.querySelectorAll('.MuiButtonBase-root:not(.Mui-disabled)')].map((control) => [`${control.closest('[data-held]')?.getAttribute('data-held') ?? ''}, ${control.textContent || control.getAttribute('aria-label') || ''}`, control]);
    };

    it.each(PLACES)('reads under a press on the %s', (place) => {
      const held = controls(place).map(([name, control]) => [name, control, press(control)] as const);
      const painted = pageIn(PRESSED);
      expect(held.length).toBeGreaterThan(0);
      expect(held.flatMap(([name, control, ripple]) => lowered(control, ripple, painted, setting).map((low) => `${name}: ${low}`))).toEqual([]);
    });

    it.each(PLACES)('reads under the focus, and shows it with a ring, on the %s', async (place) => {
      const wrong: string[] = [];
      for (const [name, control] of controls(place)) {
        await focusOn(control);
        const painted = pageIn(['focus-visible']);
        wrong.push(...lowered(control, control.querySelector('.MuiTouchRipple-ripplePulsate'), painted, setting).map((low) => `${name}: ${low}`));
        const outline = painted.stated(control, 'outline') ?? '';
        const drawn = outline.includes('transparent') ? painted.stated(control, 'box-shadow')?.includes('inset') : outline.includes('solid');
        if (!drawn) wrong.push(`${name}: no ring`);
      }
      expect(wrong).toEqual([]);
    });
  });
};
