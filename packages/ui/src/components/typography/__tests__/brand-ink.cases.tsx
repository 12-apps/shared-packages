import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { HERE, hexOf, inkOfText, lowest, over, SCHEMES, style, type Brand, type Built, type Mode, type Part, type Renderer } from './family-ink.cases';
import { alpha, darken, decomposeColor, lighten } from '../../../tokens/color';
import { ANY_SEED, heldForAnySeed, FEW_SEEDS, READS_FOR_SURE, type Drawn, type Setting } from '../../../tokens/__tests__/any-seed';
import { raisedEdgeColor } from '../../../tokens/raised-paper.core';
import { NavigationProvider } from '../../navigation/Link/navigation-context';
import { quoteInks } from '../Blockquote/Blockquote.inks';
import { codeInk, gutterInk, languageInk } from '../Code/Code.inks';
import { inkOf } from '../Text/Text.ink';

/** Invented pairs, none of them a default of this package: one that reads by day, a pale one and a dark one, and two more. */
const BRANDS: Record<string, Brand> = {
  'reads by day': { primary: '#2f5d8a', secondary: '#8a2f6b' },
  pale: { primary: '#9fd8c4', secondary: '#f0c987' },
  dark: { primary: '#1c2b4a', secondary: '#40210f' },
  mid: { primary: '#c96f4a', secondary: '#4a9b6f' },
};
/** Every role a `Text` takes, on both fills a `Box` paints with it, under either ink named for a fill. */
const FILLS = (['primary', 'success', 'warning', 'danger', 'info'] as const).flatMap((role) =>
  (['main', 'solid'] as const).flatMap((step) => (['onFill', 'onSolid'] as const).map((ink) => [role, step, ink] as const)));
const CASES = Object.keys(BRANDS).flatMap((name) => (['light', 'dark'] as const).map((mode) => [name, mode] as const));

/** The hue of a colour in degrees, and how strong it is, written out here. */
const hueOf = (color: string): { hue: number; spread: number } => {
  const [r = 0, g = 0, b = 0] = decomposeColor(color).values;
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const spread = most - least;
  if (spread === 0) return { hue: 0, spread };
  const sector = most === r ? (g - b) / spread : most === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  return { hue: (sector * 60 + 360) % 360, spread };
};
const turnBetween = (a: string, b: string): number => {
  const apart = Math.abs(hueOf(a).hue - hueOf(b).hue);
  return Math.min(apart, 360 - apart);
};

/** What a role's own word stands on: the page, the paper and, by night, the paper of a raised Card, which MUI lightens. */
const underWords = (mode: Mode, page: string, paper: string): string[] => [page, paper, ...(mode === 'dark' ? [raisedEdgeColor(paper, 1)] : [])].map(hexOf);

const shareOf = (color: string): number => decomposeColor(color).values[3] ?? 1;

/** The shade drawn one step before `drawn` on the walk from `typed`: a hundredth more see-through, or 4% less light or dark. */
function stepBefore(typed: string, drawn: string): string {
  if (shareOf(drawn) < 1) return alpha(typed, shareOf(drawn) - 0.01);
  const walk = [lighten, darken].map((shift) => [typed, ...Array.from({ length: 25 }, (_, step) => shift(typed, (step + 1) * 0.04))]);
  const found = walk.flatMap((shades) => shades.flatMap((shade, at) => (at > 0 && hexOf(shade) === hexOf(drawn) ? [shades[at - 1] ?? typed] : [])));
  expect(found, `${drawn} is a shade of ${typed}`).not.toHaveLength(0);
  return found[0] ?? typed;
}

/** `typed` itself where it reads on every ground; else the first shade of the same hue that does. */
function expectOwnShade(words: string, drawn: string, typed: string, grounds: readonly string[], fades = false): void {
  if (!fades && lowest(typed, grounds) >= 4.5) {
    expect(hexOf(drawn), words).toBe(hexOf(typed));
    return;
  }
  expect(lowest(drawn, grounds), words).toBeGreaterThanOrEqual(4.5);
  // A channel is a whole number, so the weaker the colour the more a rounded one turns its hue.
  expect(turnBetween(drawn, typed), words).toBeLessThanOrEqual(1 + 60 / Math.max(1, hueOf(drawn).spread));
  if (!fades || lowest(alpha(typed, 0.8), grounds) < 4.5) expect(lowest(stepBefore(typed, drawn), grounds), words).toBeLessThan(4.5 * READS_FOR_SURE);
}

/** Run by the web and the native twin: a host's own brand is what every ink starts from (FUT-8230). */
export function brandInkCases({ parts, themed }: Renderer): void {
  const { Text, Paragraph, Heading, Link, Code, Blockquote, Box } = parts as Record<keyof Renderer['parts'], Part & React.FC<Record<string, unknown>>>;

  const seeded = (seed: string, { mode, contrast }: Setting) => themed(mode, { contrast }, { primary: seed, secondary: seed });

  /** The colours under each ink, laid here and not by the package. */
  const groundsOf = ({ palette }: Built) => {
    const flat = [palette.background.default, palette.background.paper].map(hexOf);
    const washed = (color: string, ...shares: number[]): string[] => flat.flatMap((ground) => shares.map((share) => over(share, hexOf(color), ground)));
    return { flat, washed };
  };

  /** Every ink the family calculates from the brand, asked of its own functions: a render of a thousand would take minutes. */
  const inksOf = (seed: string, setting: Setting): Drawn[] => {
    const { theme } = seeded(seed, setting);
    const { primary, text, background, action } = theme.palette;
    const { flat, washed } = groundsOf(theme);
    const words = underWords(setting.mode, background.default, background.paper);
    const source = { mode: setting.mode, text, paper: background.paper, page: background.default, role: primary, washes: [action.hover, action.selected], theme };
    const quote = washed(primary.main, 0.05);
    const inline = washed(primary.main, 0.08);
    const inks = quoteInks(theme, 'default', primary.main);
    return [
      { what: 'main', ink: inkOf('primary', 'main', source), on: words, typed: primary.main },
      { what: 'onPage', ink: inkOf('primary', 'onPage', source), on: words, typed: primary.main },
      { what: 'light', ink: inkOf('primary', 'light', source), on: flat, typed: primary.light },
      { what: 'dark', ink: inkOf('primary', 'dark', source), on: flat, typed: primary.dark },
      { what: 'onWash', ink: inkOf('primary', 'onWash', source), on: flat },
      { what: 'onTint', ink: inkOf('primary', 'onTint', source), on: washed(primary.main, 0.08, 0.18) },
      { what: 'onFill', ink: inkOf('primary', 'onFill', source), on: flat, typed: primary.contrastText },
      { what: 'onSolid', ink: inkOf('primary', 'onSolid', source), on: flat, typed: primary.contrastText },
      { what: 'caption', ink: inkOf('primary', 'main', { ...source, quiet: true }), on: words },
      { what: 'inline code', ink: codeInk(theme, 'inline'), on: inline, typed: setting.mode === 'dark' ? primary.main : primary.dark },
      { what: 'line number', ink: gutterInk(theme, 'inline'), on: inline },
      { what: 'language', ink: languageInk(theme, 'highlight'), on: [background.paper] },
      { what: 'quote', ink: inks.text, on: quote, typed: text.primary },
      { what: 'author', ink: inks.author, on: quote },
      { what: 'source', ink: inks.source, on: quote, typed: text.secondary },
    ];
  };

  heldForAnySeed('the Text family', inksOf, ANY_SEED.filter((_, at) => at % 2 === 0));

  heldForAnySeed(
    'the Text family, rendered',
    (seed, setting) => {
      const { theme, wrap } = seeded(seed, setting);
      const { washed } = groundsOf(theme);
      const { primary, background } = theme.palette;
      const fills = FILLS.map(([role, step, ink]) => ({ role, step, ink, what: `${role} ${ink} on ${step}` }));
      const view = render(wrap(<NavigationProvider binding={HERE}>
        <Text color="primary">text</Text>
        <Text color="primary" variant="caption">caption</Text>
        <Paragraph color="primary">paragraph</Paragraph>
        <Heading color="primary">heading</Heading>
        <Link to="/a" color="primary">link</Link>
        <Code variant="inline">code</Code>
        <Blockquote color="primary">quote</Blockquote>
        {fills.map(({ role, step, ink, what }) => <Box key={what} dataTestId={what} bg={role} bgStep={step}><Text color={role} ink={ink}>{what}</Text></Box>)}
      </NavigationProvider>));
      const on: Record<string, string[]> = { code: washed(primary.main, 0.08), quote: washed(primary.main, 0.05), ...Object.fromEntries(fills.map(({ what }) => [what, [String(style(what).backgroundColor)]])) };
      const drawn = ['text', 'caption', 'paragraph', 'heading', 'link', 'code', 'quote', ...fills.map(({ what }) => what)].map((what) => ({ what, ink: inkOfText(what), on: on[what] ?? underWords(setting.mode, background.default, background.paper) }));
      view.unmount();
      return drawn;
    },
    FEW_SEEDS,
  );

  /** Draws every member that takes the brand's colour, and says what each starts from and stands on. */
  const drawnWith = (brand: Brand, mode: Mode) => {
    const { theme, wrap } = themed(mode, {}, brand);
    const { primary, action } = theme.palette;
    const view = render(wrap(<NavigationProvider binding={HERE}>
        <Text color="primary">main</Text>
        <Text color="primary" ink="onPage">onPage</Text>
        <Text color="primary" ink="onWash">onWash</Text>
        <Text color="primary" ink="onTint">onTint</Text>
        <Text color="primary" variant="caption" fade={false}>caption</Text>
        <Text color="primary" variant="caption">faded</Text>
        <Paragraph color="primary">paragraph</Paragraph>
        <Heading color="primary">heading</Heading>
        <Link to="/a" color="primary">link</Link>
        <Code variant="inline">code</Code>
        <Blockquote color="primary">quote</Blockquote>
        <Box bg="primary" dataTestId="fill-primary"><Text color="primary" ink="onFill">on it</Text></Box>
        <Box bg="secondary" dataTestId="fill-secondary" />
      </NavigationProvider>));
    const { page, paper, body } = SCHEMES[mode];
    const flat = [page, paper];
    const raised = mode === 'dark' ? over(0.118, '#ffffff', paper) : paper;
    const under = [...flat, raised];
    const layer = (wash: string, ground: string): string => over(shareOf(wash), hexOf(wash), hexOf(ground));
    const washed = [...under, ...under.flatMap((ground) => [layer(action.hover, ground), layer(action.selected, ground), over(0.1, body, hexOf(ground))])];
    const tinted = (...shares: number[]): string[] => flat.flatMap((ground) => shares.map((share) => over(share, brand.primary, ground)));
    const stands: Record<string, [typed: string, grounds: string[]]> = {
      ...Object.fromEntries(['main', 'onPage', 'caption', 'faded', 'paragraph', 'heading', 'link'].map((words) => [words, [primary.main, underWords(mode, page, paper)]])),
      onWash: [primary.main, washed],
      onTint: [mode === 'dark' ? primary.light : primary.dark, tinted(0.08, 0.18)],
      code: [mode === 'dark' ? primary.main : primary.dark, tinted(0.08)],
    };
    return { theme, view, stands };
  };

  describe('a host\'s own brand is kept, and its contrast calculated from it (FUT-8230)', () => {
    it.each(CASES)('draws the typed colour where it reads, else the nearest shade of its hue: %s, %s', (name, mode) => {
      const brand = BRANDS[name] as Brand;
      const { stands } = drawnWith(brand, mode);
      for (const [words, [typed, grounds]] of Object.entries(stands)) expectOwnShade(words, inkOfText(words), typed, grounds, words === 'faded');
    });

    it.each(CASES)('paints every fill in the hex the brand typed: %s, %s', (name, mode) => {
      const brand = BRANDS[name] as Brand;
      const { theme } = drawnWith(brand, mode);
      expect([theme.palette.primary.main, theme.palette.secondary.main]).toEqual([brand.primary, brand.secondary]);
      expect([style('fill-primary').backgroundColor, style('fill-secondary').backgroundColor].map(hexOf)).toEqual([brand.primary, brand.secondary]);
      const pair = theme.palette.primary.contrastText;
      if (lowest(pair, [brand.primary]) >= 4.5) expect(hexOf(inkOfText('on it'))).toBe(hexOf(pair));
      expect(lowest(inkOfText('on it'), [brand.primary])).toBeGreaterThanOrEqual(4.5);
    });

    it.each(['light', 'dark'] as const)('draws a different ink for a different brand, in every member, %s', (mode) => {
      const seen = Object.values(BRANDS).map((brand) => {
        const { view, stands } = drawnWith(brand, mode);
        const inks = Object.keys(stands).map((words) => [words, inkOfText(words)] as const);
        view.unmount();
        return inks;
      });
      for (const [at, [words]] of (seen[0] ?? []).entries()) expect(new Set(seen.map((inks) => inks[at]?.[1])).size, words).toBe(seen.length);
    });
  });
}
