import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { HERE, hexOf, inkOfText, lowest, style, type Part, type Renderer } from './family-ink.cases';
import { alpha } from '../../../tokens/color';
import { resolveContrast } from '../../../tokens/contrast.core';
import { paintedOver } from '../../../tokens/hold-contrast';
import { NavigationProvider } from '../../navigation/Link/navigation-context';

/** Invented brands: a pale one and a dark one. */
const PALE = { primary: '#9fd8c4', secondary: '#f0c987' };
const DARK = { primary: '#1c2b4a', secondary: '#40210f' };
const MODES = ['light', 'dark'] as const;
const CASES = (['inverse', 'inverse-opaque', 'primary', 'danger'] as const).flatMap((bg) => MODES.flatMap((mode) => [PALE, DARK].map((brand) => [bg, mode, brand] as const)));

/**
 * Run by the web and the native twin: on a Box in the body ink, in a role's fill or white by night, a word that names a
 * role keeps the ink the theme typed, where one moved to read on the page could read lower (FUT-8230); the body and the
 * muted ink keep theirs where it reads on that fill, and are the nearest one that does where it does not (FUT-8028).
 */
export function inkBandCases({ parts, themed }: Renderer): void {
  const { Text, Paragraph, Heading, Link, Box } = parts as Record<keyof Renderer['parts'], Part & React.FC<Record<string, unknown>>>;

  const words = (at: string) => (
    <>
      <Text color="primary">{`main ${at}`}</Text>
      <Text color="primary" ink="light">{`light ${at}`}</Text>
      <Text color="primary" ink="dark">{`dark ${at}`}</Text>
      <Text color="primary" ink="onTint">{`onTint ${at}`}</Text>
      <Text color="secondary">{`muted ${at}`}</Text>
      <Text>{`body ${at}`}</Text>
      <Paragraph color="primary">{`paragraph ${at}`}</Paragraph>
      <Heading color="primary">{`heading ${at}`}</Heading>
      <Link to="/a" color="primary">{`link ${at}`}</Link>
      <Text color="primary" variant="caption">{`caption ${at}`}</Text>
      <Text color="primary" ink="onPage">{`onPage ${at}`}</Text>
      <Text color="primary" ink="onWash">{`onWash ${at}`}</Text>
    </>
  );
  const PAGE = ['main', 'light', 'dark', 'onTint', 'muted', 'body', 'paragraph', 'heading', 'link', 'caption', 'onPage', 'onWash'];
  const inksAt = (at: string, names = PAGE): string[] => names.map((name) => inkOfText(`${name} ${at}`));

  describe('a word on a Box that is no page (FUT-8230)', () => {
    it.each(CASES)('is drawn as the theme typed it, and a body or a muted word reads on the fill: %s, %s, %o', (bg, mode, brand) => {
      const { theme, wrap } = themed(mode, {}, brand);
      const { primary, text } = theme.palette;
      render(wrap(<NavigationProvider binding={HERE}>{words('outside')}<Box bg={bg} dataTestId="fill"><Box p={1} bg="hover" dataTestId="wash"><Box bg="transparent">{words('on it')}</Box></Box></Box></NavigationProvider>));
      const typed = [primary.main, primary.light, primary.dark, mode === 'dark' ? primary.light : primary.dark, primary.main, primary.main, primary.main];
      expect(inksAt('on it', ['main', 'light', 'dark', 'onTint', 'paragraph', 'heading', 'link']).map(hexOf)).toEqual(typed.map(hexOf));
      // The theme states no contrast, so a brand's fill and any other ask the same number.
      const { text: asked } = resolveContrast();
      const under = paintedOver([style('wash').backgroundColor], [style('fill').backgroundColor]);
      for (const [name, ink] of [['muted', text.secondary], ['body', text.primary]] as const) {
        const drawn = inkOfText(`${name} on it`);
        if (lowest(ink, under) >= asked) expect(hexOf(drawn)).toBe(hexOf(ink));
        else expect(lowest(drawn, under)).toBeGreaterThanOrEqual(asked);
      }
      expect(inkOfText('caption on it').replace(/\s/g, '')).toBe(alpha(primary.main, 0.8).replace(/\s/g, ''));
    });

    it.each(MODES)('is on the page again on a solid Box, and as typed under a theme of its own on the band: %s', (mode) => {
      const { wrap } = themed(mode, {}, mode === 'light' ? PALE : DARK);
      render(wrap(<NavigationProvider binding={HERE}>
        {words('outside')}
        <Box bg="inverse">
          <Box bg="paper">{words('on paper')}</Box>
          {wrap(words('in a scope'))}
          {words('on the band')}
        </Box>
      </NavigationProvider>));
      expect(inksAt('on paper')).toEqual(inksAt('outside'));
      expect(inksAt('in a scope')).toEqual(inksAt('on the band'));
      expect(inkOfText('main on the band')).not.toBe(inkOfText('main outside'));
    });

    it('goes back on a band inside a paper inside a band, and a tint over the band is no band', () => {
      const { theme, wrap } = themed('light', {}, PALE);
      render(wrap(<Box bg="inverse"><Box bg="paper"><Box bg="inverse"><Text color="primary">deep</Text></Box><Box bg="inverse" tint={{ color: 'primary', alpha: 0.1 }}><Text color="primary">tinted</Text></Box></Box></Box>));
      expect(hexOf(inkOfText('deep'))).toBe(hexOf(theme.palette.primary.main));
      expect(hexOf(inkOfText('tinted'))).not.toBe(hexOf(theme.palette.primary.main));
    });

    it.each((['white', 'always-light'] as const).flatMap((bg) => [undefined, { primary: '#7a4b12', secondary: '#24507a' }].map((brand) => [bg, brand] as const)))(
      'keeps the typed ink on a light tile by night, and is held on one by day: %s, %o',
      (bg, brand) => {
        const names = ['primary', 'danger'].flatMap((color) => (['main', 'dark'] as const).map((ink) => [color, ink] as const));
        for (const mode of MODES) {
          const { theme, wrap } = themed(mode, {}, brand);
          const word = (at: string) => names.map(([color, ink]) => <Text key={color + ink} color={color} ink={ink}>{`${mode} ${color} ${ink} ${at}`}</Text>);
          const { unmount } = render(wrap(<>{word('outside')}<Box bg={bg}>{word('on it')}<Box bg="paper">{word('back')}</Box></Box></>));
          const at = (where: string) => names.map(([color, ink]) => hexOf(inkOfText(`${mode} ${color} ${ink} ${where}`)));
          const palette = theme.palette as unknown as Record<string, Record<'main' | 'dark', string> | undefined>;
          const typed = names.map(([color, ink]) => hexOf((palette[color] ?? palette.error)?.[ink] ?? ''));
          expect(at('on it')).toEqual(mode === 'dark' ? typed : at('outside'));
          expect(at('back')).toEqual(at('outside'));
          unmount();
        }
      },
    );

    it('leaves the ground a Box inside paints as it is on the page, and reads its line on the band round it', () => {
      const { theme, wrap } = themed('light', {}, PALE);
      const fills = ['primary', 'secondary', 'paper', 'soft-success', 'success'];
      const boxes = (at: string) => fills.map((bg) => <Box key={bg} bg={bg} borderColor="primary" bordered dataTestId={`${at}-${bg}`} />);
      render(wrap(<>{boxes('page')}<Box bg="inverse" dataTestId="round">{boxes('band')}</Box></>));
      const grounds = (at: string) => fills.map((bg) => style(`${at}-${bg}`).backgroundColor);
      expect(grounds('band')).toEqual(grounds('page'));
      const { paper, default: page } = theme.palette.background;
      const round = paintedOver([style('round').backgroundColor], [paper, page]);
      for (const bg of fills) {
        // A role's fill is its own edge; a paper or a wash is read beside the line too.
        const beside = ['paper', 'soft-success'].includes(bg) ? [style(`band-${bg}`).backgroundColor] : [];
        expect(lowest(style(`band-${bg}`).borderTopColor, [...round, ...beside]), bg).toBeGreaterThanOrEqual(resolveContrast().nonText);
      }
    });

    it('keeps the content mounted when the ground turns', () => {
      const { wrap } = themed('light', {}, PALE);
      const mounted: string[] = [];
      const Probe = () => {
        React.useEffect(() => void mounted.push('once'), []);
        return null;
      };
      const view = render(wrap(<Box><Probe /></Box>));
      view.rerender(wrap(<Box bg="inverse"><Probe /></Box>));
      view.rerender(wrap(<Box bg="paper"><Probe /></Box>));
      expect(mounted).toEqual(['once']);
    });
  });
}
