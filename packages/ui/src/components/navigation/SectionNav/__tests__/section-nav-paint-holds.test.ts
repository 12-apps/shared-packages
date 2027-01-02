/** `SectionNav`'s inks on the washes a theme makes strong, and the looks its brand states by name (FUT-8241). */
import { describe, expect, it } from 'vitest';

import { laid, strong } from './section-nav-strong.cases';
import { type Setting, SETTINGS } from '../../../../test-utils/__tests__/contrast-grid';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { decomposeColor } from '../../../../tokens/color';
import { paintedBy } from '../../../../tokens/page-around';
import { createEntry, litPill, navMuted, navRing, pressedSlot, quietPill, railRow, raisedPaint, sheetEntry } from '../SectionNav.paint';

const washed: Setting[] = SETTINGS.map((setting) => ({ ...setting, name: `${setting.name}, strong washes`, theme: strong(setting.theme) }));

describe.each(washed)('$name', ({ theme, text, nonText }) => {
  const { hover, selected } = theme.palette.action;
  const reads = (ink: string, asked: number, ...grounds: string[]): void => {
    for (const ground of grounds) expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(asked - 0.005);
  };

  it("holds the keyboard's ring on the paper and on the wash the part lays there", () => {
    reads(navRing(theme, hover), nonText, laid(theme), laid(theme, hover));
  });

  it('holds a pressed slot, its glyph and its word', () => {
    const inks = { icon: litPill(theme).ink, label: navMuted(theme) };
    const idle = pressedSlot(theme, inks, false);
    const lit = pressedSlot(theme, inks, true);
    reads(idle.label, text, laid(theme, hover));
    reads(idle.icon, nonText, laid(theme, hover));
    reads(lit.icon, nonText, laid(theme, hover, litPill(theme).ground));
  });

  it("paints the quiet count's pill one flat colour, and holds the count on it", () => {
    const { ground, ink } = quietPill(theme);
    expect(decomposeColor(ground).values).toHaveLength(3);
    expect(ground).toBe(laid(theme, selected));
    reads(ink, text, ground);
  });

  it.each([true, false])('holds a row, an entry and its ring, present place %s', (active) => {
    const row = railRow(theme, active);
    const entry = sheetEntry(theme, active);
    const created = createEntry(theme, active);
    const washes = active ? Object.values(created.washes) : [hover];
    for (const [inks, grounds] of [
      [row, [laid(theme, row.hover)]],
      [entry, [laid(theme, entry.ground)]],
      [created, washes.map((wash) => laid(theme, wash))],
    ] as const) {
      reads(inks.word, text, ...grounds);
      reads(inks.icon, nonText, ...grounds);
      reads(inks.muted, text, ...grounds);
    }
    reads(created.ring, nonText, laid(theme), ...washes.map((wash) => laid(theme, wash)));
  });
});

describe.each(SETTINGS)('$name', ({ name, theme, nonText }) => {
  const solved = name.includes('solved');

  it("tells the present place by the brand's colour, in its word and its icon", () => {
    const { primary } = theme.palette;
    const [present, other] = [railRow(theme, true), railRow(theme, false)];
    expect(present.word).not.toBe(other.word);
    if (solved) expect(present).toMatchObject({ word: primary.selectedText, icon: primary.selectedMark });
  });

  it("paints the lit slot's pill at the brand's banner wash, and no fainter", () => {
    const { primary } = theme.palette;
    const pill = litPill(theme).ground;
    if (solved) expect(pill).toBe(primary.bannerWash);
    else expect(decomposeColor(pill).values[3]).toBe(0.14);
  });

  it('draws the line of a raised button its page swallows, as the theme solved it', () => {
    const { edge } = raisedPaint(theme);
    expect(edge).toBe(theme.palette.primary.outline ?? undefined);
    if (edge) expect(exactSeen(edge, theme.palette.background.default)).toBeGreaterThanOrEqual(nonText - 0.005);
  });

  it('draws the line of a raised button on a Box filled with its own colour', () => {
    const fill = theme.palette.primary.main;
    const { edge } = raisedPaint(paintedBy(theme, { own: [fill] }));
    expect(exactSeen(edge ?? fill, fill)).toBeGreaterThanOrEqual(nonText - 0.005);
  });
});
