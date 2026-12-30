import { act, cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { wordsIn, type Word } from './Box.fill-words.cases';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { solidLook } from '../../../form/Button/Button.hover';
import { contrastText, createUiTheme, type UiTheme } from '../../../../tokens/theme';

/** Every fill a host picks, in both of its steps: the ink is held on the one the `Box` paints. */
const FILLS = (['primary', 'secondary', 'danger', 'info'] as const).flatMap((bg) => (['main', 'solid'] as const).map((bgStep) => ({ bg, bgStep })));
type Fill = (typeof FILLS)[number];

export interface OwnGround {
  part: React.ReactElement;
  /** Opens what the part keeps shut. */
  open?: () => void | Promise<void>;
}

interface Renderer {
  name: 'web' | 'native';
  /** `children` inside a `Box` with the test id `box`, on that `fill` or on the page, under `theme`. */
  boxed: (theme: UiTheme, children: React.ReactNode, fill?: Fill) => React.ReactElement;
  /** The parts that paint a ground of their own under their words, opaque or see-through. */
  parts: Readonly<Record<string, OwnGround>>;
  /** The parts whose words stand on the fill, by themselves or under a wash. */
  onTheFill: Readonly<Record<string, React.ReactElement>>;
}

/** The number a word is asked for, and the least a word that never made it may keep. */
const ASKED = 4.5;

/** The screen's rounding of one colour to whole channels. */
const ROUNDED = 0.002;

/** The invented brands: the default, a mid tone that neither ink reads far from, and a dark one. */
const BRANDS = [undefined, '#d8337b', '#1b2a4a'] as const;
const THEMES = (['light', 'dark'] as const).flatMap((mode) => BRANDS.map((primary) => [mode, primary ?? 'default', primary] as const));

/** Rounding of two ratios measured on the same ground. */
const SAME = 0.01;

/**
 * A `Box` hands every ink down as the theme typed it, so a part with a ground of its own reads there no worse than with the
 * ink it has on the page, whatever fill lies around, and whether or not it says that it paints a paper (FUT-8028).
 */
export function ownGroundCases({ name, boxed, parts, onTheFill }: Renderer): void {
  const drawnFor = async (theme: UiTheme, { part, open }: OwnGround, fill?: Fill): Promise<Word[]> => {
    render(boxed(theme, part, fill));
    await act(async () => open?.());
    // What opens over the page stands outside the box.
    const over = wordsIn(document.body).filter(({ text }) => text !== '');
    const inside = wordsIn(screen.getByTestId('box'));
    cleanup();
    return open || inside.length === 0 ? over : inside;
  };

  describe(`a part with a ground of its own inside a filled Box, ${name} (FUT-8028)`, () => {
    it.each(Object.keys(parts).flatMap((part) => THEMES.map((theme) => [part, ...theme] as const)))('%s reads no worse than with the inks of the page: %s, %s', async (part, mode, _, primary) => {
      const theme = createUiTheme({ mode, ...(primary && { palette: { primary } }) });
      const one = parts[part] as OwnGround;
      const onPage = await drawnFor(theme, one);
      expect(onPage.length).toBeGreaterThan(0);
      const worse: string[] = [];
      for (const fill of FILLS) {
        const drawn = await drawnFor(theme, one, fill);
        expect(drawn.map(({ text }) => text)).toEqual(onPage.map(({ text }) => text));
        drawn.forEach(({ text, ink, ground }, at) => {
          const [reads, typed] = [exactSeen(ink, ground), exactSeen(onPage[at]?.ink ?? ink, ground)];
          if (reads < typed - SAME) worse.push(`${fill.bg} ${fill.bgStep}, "${text}": ${ink} on ${ground} reads ${reads.toFixed(2)}, and ${typed.toFixed(2)} with the page's`);
        });
      }
      expect(worse).toEqual([]);
    });
  });

  describe(`a part whose words stand on the fill of a Box, ${name} (FUT-8028)`, () => {
    // A solid brand was once painted in a shade that its label reads on, and is painted as declared now: the ink answers for it.
    it.each(Object.keys(onTheFill).flatMap((part) => THEMES.map((theme) => [part, ...theme] as const)))('%s reads at the number asked, or no worse than on a shade made for its label: %s, %s', async (part, mode, _, primary) => {
      const theme = createUiTheme({ mode, ...(primary && { palette: { primary } }) });
      const words = onTheFill[part];
      const worse: string[] = [];
      for (const fill of FILLS) {
        const { main } = theme.palette[fill.bg];
        const shade = fill.bgStep === 'solid' ? solidLook({ main, contrastText: contrastText(main) }).ground : main;
        const before = await drawnFor(theme, { part: <div style={{ backgroundColor: shade }}>{words}</div> });
        const drawn = await drawnFor(theme, { part: <div>{words}</div> }, fill);
        const onPage = await drawnFor(theme, { part: <div>{words}</div> });
        expect(drawn.length).toBeGreaterThan(0);
        expect(drawn.map(({ text }) => text)).toEqual(before.map(({ text }) => text));
        drawn.forEach(({ text, ink, ground }, at) => {
          const [reads, read] = [exactSeen(ink, ground), exactSeen(before[at]?.ink ?? ink, before[at]?.ground ?? shade)];
          // On a paper of the part's own the fill is no excuse: the words read as they do on the page.
          const home = onPage[at];
          const least = home?.ground === ground ? exactSeen(home.ink, home.ground) : Math.min(ASKED, read);
          if (reads < least - ROUNDED) worse.push(`${fill.bg} ${fill.bgStep}, "${text}": ${ink} on ${ground} reads ${reads.toFixed(3)}, ${least.toFixed(3)} asked, and ${read.toFixed(3)} on ${shade}`);
        });
      }
      expect(worse).toEqual([]);
    });
  });
}
