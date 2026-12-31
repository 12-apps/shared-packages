/** Our Avatar on a ground its host chose (`fill`), inside a chip: the chip paints the disc, so it lays the fill too (FUT-8232). */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { SETTINGS, themeAt } from './chip-outlined-ink.cases';
import { Avatar } from '../../Avatar/Avatar';
import { Chip } from '../Chip';
import type { UiTheme } from '../../../../tokens/theme';
import { UiProvider } from '../../../../provider/UiProvider';

afterEach(cleanup);

/** Grounds a host gives: a dark one, a light one, a mid one. */
const HOST_FILLS = ['rgb(180, 40, 40)', 'rgb(255, 212, 0)', 'rgb(233, 30, 99)'] as const;
/** A chip of each variant, and an Avatar with no colour, with a status and with the neutral. */
const CHIPS = [['filled', 'primary'], ['soft', 'success'], ['outlined', 'neutral']] as const;
const OWN = [undefined, 'danger', 'neutral'] as const;

/** A colour as the browser writes it. */
function written(color: string): string {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
}

// jsdom ranks no selector over another, so what the chip lays on the disc is read from its rules, in their order: a
// browser takes the last value it can read.
const laidOn = (theme: UiTheme, chip: React.JSX.Element): { inks: string[]; grounds: string[] } => {
  const { container, unmount } = render(<UiProvider theme={theme}>{chip}</UiProvider>);
  const own = [...(container.querySelector('.MuiChip-root') as HTMLElement).classList].filter((name) => name.startsWith('css-'));
  const rules = ([...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]) as CSSStyleRule[]).filter(
    (rule) => own.some((name) => rule.selectorText?.startsWith(`.${name}`)) && rule.selectorText.endsWith(' .MuiChip-avatar'),
  );
  const [inks, grounds] = ['color', 'background-color'].map((property) => rules.map((rule) => rule.style.getPropertyValue(property)).filter(Boolean).map(written));
  unmount();
  return { inks: inks ?? [], grounds: grounds ?? [] };
};

describe.each(SETTINGS)('our Avatar on a fill of its host, in a Chip, %s, words at %s and marks at %s', (mode, text, nonText) => {
  const theme = themeAt(mode, [text, nonText]);

  it.each(HOST_FILLS)('keeps %s under the initials that read on it, in every chip', (fill) => {
    for (const own of OWN) {
      const { unmount } = render(<UiProvider theme={theme}><Avatar color={own} fill={fill} fallback="A" dataTestId="alone" /></UiProvider>);
      const { color: ink, backgroundColor: ground } = getComputedStyle(screen.getByTestId('alone'));
      unmount();
      expect(ground, 'alone').toBe(fill);
      for (const [variant, color] of CHIPS) {
        const what = `Avatar ${own ?? 'with no colour'} in a ${variant} ${color} chip`;
        const accent = laidOn(theme, <Chip label="a" color={color} variant={variant} avatar={<Avatar color={own} fallback="A" />} />).grounds.at(-1);
        const laid = laidOn(theme, <Chip label="a" color={color} variant={variant} avatar={<Avatar color={own} fill={fill} fallback="A" />} />);
        // The accent first: a browser that cannot read the fill keeps it.
        expect(laid.grounds.slice(-2), what).toEqual([accent, fill]);
        expect(laid.inks.at(-1), what).toBe(written(ink));
      }
    }
  });

  it('lays nothing more on an Avatar with no fill, or with one it cannot show', () => {
    const plain = laidOn(theme, <Chip label="a" avatar={<Avatar fallback="A" />} />);
    expect(laidOn(theme, <Chip label="a" avatar={<Avatar fill="" fallback="A" />} />)).toEqual(plain);
    expect(laidOn(theme, <Chip label="a" avatar={<Avatar fill={HOST_FILLS[0]} loading fallback="A" />} />).grounds).not.toContain(HOST_FILLS[0]);
  });
});
