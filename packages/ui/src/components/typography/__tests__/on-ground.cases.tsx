import { render } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { hexOf, inkOfText, lowest, over, SCHEMES, style, type Mode, type Part, type Renderer } from './family-ink.cases';
import { holdContrast } from '../../form/Button/Button.hover';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';

const MODES = ['light', 'dark'] as const;
const ROLES = ['primary', 'success', 'warning', 'danger', 'info'] as const;
const NAMED = ['onFill', 'onSolid'] as const;
const PALE = { primary: '#9fd8c4', secondary: '#f0c987' };
const DARK = { primary: '#1c2b4a', secondary: '#40210f' };
const AT = MODES.flatMap((mode) => [4.5, 7].map((asked) => [mode, asked] as const));

/** Run by the web and the native twin: an ink is calculated on the ground really under the word (FUT-8230). */
export function onGroundCases({ parts, themed, Respread }: Renderer): void {
  const { Text, Box } = parts as Record<keyof Renderer['parts'], Part & React.FC<Record<string, unknown>>>;
  const flat = (mode: Mode): string[] => [SCHEMES[mode].page, SCHEMES[mode].paper];

  describe('an ink on the ground really under it (FUT-8230)', () => {
    it.each(AT)('reads onFill and onSolid with no fill around on the page and on a neutral Box, %s at %s', (mode, asked) => {
      const { wrap } = themed(mode, { contrast: { text: asked } });
      const words = (where: string) => ROLES.flatMap((role) => NAMED.map((ink) => <Text key={role + ink} color={role} ink={ink}>{`${role} ${ink} ${where}`}</Text>));
      render(wrap(<>{words('bare')}<Box bg="paper">{words('on paper')}</Box></>));
      for (const where of ['bare', 'on paper']) {
        for (const role of ROLES) for (const ink of NAMED) expect(lowest(inkOfText(`${role} ${ink} ${where}`), flat(mode)), `${role} ${ink} ${where}`).toBeGreaterThanOrEqual(asked);
      }
    });

    it.each(NAMED)('lays a fill that lets the page through over it before measuring %s', (ink) => {
      const { theme, wrap } = themed('light', {});
      const { palette } = theme;
      const change = { palette: { ...palette, primary: { ...palette.primary, contrastText: '#111111' }, text: { ...palette.text, primary: 'rgba(0, 0, 0, 0.87)' } } };
      render(wrap(<Respread change={change}><Box bg="inverse"><Text color="primary" ink={ink}>word</Text></Box></Respread>));
      const seen = flat('light').map((ground) => over(0.87, '#000000', ground)).map(hexOf);
      expect(lowest(inkOfText('word'), seen)).toBeGreaterThanOrEqual(4.5);
    });

    it.each(MODES.flatMap((mode) => [PALE, DARK].flatMap((brand) => (['onPage', 'onWash'] as const).flatMap((ink) => (['white', 'inverse-opaque', 'primary', 'danger'] as const).map((bg) => [mode, ink, bg, brand] as const)))))(
      'reads an ink named for the page no lower on a fill than the typed one held there, and on the page still: %s, %s on %s, %o',
      (mode, ink, bg, brand) => {
        const { theme, wrap } = themed(mode, { contrast: { text: 7 } }, brand);
        render(wrap(<><Text color="primary" ink={ink}>outside</Text><Box bg={bg} dataTestId="fill"><Text color="primary" ink={ink}>on it</Text></Box></>));
        const [fill, drawn, page] = [[style('fill').backgroundColor], inkOfText('on it'), inkOfText('outside')];
        const plain = holdContrast(hexOf(theme.palette.primary.main), flat(mode), 4.5, ABSOLUTE_INK);
        if (ink === 'onPage') expect(lowest(drawn, fill)).toBeGreaterThanOrEqual(Math.min(7, lowest(plain, fill)) - 0.01);
        if (lowest(page, fill) >= 7.1) expect(drawn).toBe(page);
        // A dialog opened from the fill reads the same theme, and stands on the page.
        expect(lowest(drawn, flat(mode))).toBeGreaterThanOrEqual(4.5);
      },
    );

    it.each(['paper', 'primary'] as const)('hands a %s Box inside a filled one what the host wrote on the theme it received', (bg) => {
      const { wrap } = themed('light', {}, PALE);
      render(wrap(
        <Box bg="inverse">
          <Respread change={{ contrast: { text: 7 } }}>
            <Box bg={bg} dataTestId="inner">
              <Text color="primary" ink={bg === 'paper' ? 'main' : 'onFill'}>asked for seven</Text>
              <Box bg="paper"><Text color="secondary">deeper</Text></Box>
            </Box>
          </Respread>
        </Box>,
      ));
      expect(lowest(inkOfText('asked for seven'), bg === 'paper' ? flat('light') : [style('inner').backgroundColor])).toBeGreaterThanOrEqual(7);
      expect(lowest(inkOfText('deeper'), flat('light'))).toBeGreaterThanOrEqual(7);
    });
  });
}
