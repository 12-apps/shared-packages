import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { hexOf, inkOfText, lowest, over, SCHEMES, style, type Mode, type Part, type Renderer } from './family-ink.cases';
import { holdContrast } from '../../form/Button/Button.hover';
import { washGrounds } from '../Text/Text.ink';
import { inkOn } from '../../../tokens/hold-contrast';
import { quieter } from '../../../tokens/ink-for';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';

const MODES = ['light', 'dark'] as const;
const ROLES = ['primary', 'success', 'warning', 'danger', 'info'] as const;
const NAMED = ['onFill', 'onSolid'] as const;
const LAYERS = [{ bg: 'transparent' }, { bg: 'selected' }, { bg: 'hover' }, { tint: { color: 'primary', alpha: 0.18 } }, { tint: { color: 'text', alpha: 0.3 } }, { bg: 'paper', tint: { color: 'warning', alpha: 0.12 } }];
const PALE = { primary: '#9fd8c4', secondary: '#f0c987' };
const DARK = { primary: '#1c2b4a', secondary: '#40210f' };
const AT = MODES.flatMap((mode) => [4.5, 7].map((asked) => [mode, asked] as const));

/** The first opaque ground above a word: a bubble's, whose test id each platform names its own way. */
const paintedUnder = (word: string): string => {
  let at: HTMLElement | null = screen.getByText(word);
  while (at && /^$|transparent|rgba\(.*, 0\)/.test(getComputedStyle(at).backgroundColor)) at = at.parentElement;
  return getComputedStyle(at ?? document.body).backgroundColor;
};

/** Run by the web and the native twin: an ink is calculated on the ground really under the word (FUT-8230). */
export function onGroundCases({ parts, themed, Respread, fresh, overlays }: Renderer): void {
  const { Text, Box } = parts as Record<keyof Renderer['parts'], Part & React.FC<Record<string, unknown>>>;
  const { Card, Dialog, AlertDialog, StackedModal, Drawer, DropdownMenu, ContextMenu, Popover, HoverCard, Sheet, Modal, UsableModal, Tooltip, InteractiveTooltip, FixedLayer, ToastSurface } = overlays as Record<keyof Renderer['overlays'], React.FC<Record<string, unknown>>>;
  const opened: [string, (words: React.ReactNode) => React.ReactElement][] = [
    ['Card', (words) => <Card>{words}</Card>],
    ['outlined Card', (words) => <Card variant="outlined">{words}</Card>],
    ['neumorphic Card', (words) => <Card variant="neumorphic">{words}</Card>],
    ['glass Card with an accent', (words) => <Card variant="glass" accent="error">{words}</Card>],
    ['Dialog', (words) => <Dialog open>{words}</Dialog>],
    ['Dialog at the side', (words) => <Dialog open variant="drawer">{words}</Dialog>],
    ['AlertDialog', (words) => <AlertDialog open title="t" icon={words} />],
    ['StackedModal', (words) => <StackedModal open backLabel="b" onClose={() => undefined}>{words}</StackedModal>],
    ['Drawer', (words) => <Drawer open onClose={() => undefined}>{words}</Drawer>],
    ['DropdownMenu', (words) => <DropdownMenu open anchorEl={document.body} items={[{ id: 'a', label: 'a', icon: words }]} />],
    ['ContextMenu', (words) => <ContextMenu items={[{ id: 'a', label: 'a', icon: words }]}><Text>press</Text></ContextMenu>],
    ['Popover', (words) => <Popover open anchorEl={document.body}>{words}</Popover>],
    ['HoverCard', (words) => <HoverCard trigger={<button type="button">press</button>}>{words}</HoverCard>],
    ['Sheet', (words) => <Sheet open>{words}</Sheet>],
    ['Modal', (words) => <Modal open onClose={() => undefined}>{words}</Modal>],
    ['UsableModal', (words) => <UsableModal open title="t" layout="sheet" closeLabel="c" backLabel="b" onClose={() => undefined}>{words}</UsableModal>],
    ['FixedLayer with a surface', (words) => <FixedLayer surface="raised">{words}</FixedLayer>],
    ['Tooltip of glass', (words) => <InteractiveTooltip clickable variant="glass" pinnedContent={words} hoverContent="h"><button type="button">press</button></InteractiveTooltip>],
  ];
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

    it.each(MODES.flatMap((mode) => [PALE, DARK].flatMap((brand) => (['onPage', 'onWash'] as const).flatMap((ink) => (['white', 'inverse-opaque', 'primary', 'danger'] as const).flatMap((bg) => (['body', 'caption'] as const).map((variant) => [mode, ink, bg, brand, variant] as const))))))(
      'reads an ink named for the page no lower on a fill than the typed one held there, and on the page still: %s, %s on %s, %o, %s',
      (mode, ink, bg, brand, variant) => {
        const { theme, wrap } = themed(mode, { contrast: { text: 7 } }, brand);
        render(wrap(<><Text variant={variant} color="primary" ink={ink}>outside</Text><Box bg={bg} dataTestId="fill"><Text variant={variant} color="primary" ink={ink}>on it</Text></Box></>));
        const [fill, drawn, page] = [[style('fill').backgroundColor], inkOfText('on it'), inkOfText('outside')];
        const { text, action, background } = theme.palette;
        const washes = washGrounds({ mode, text, page: background.default, paper: background.paper, washes: [action.hover, action.selected] });
        const typed = holdContrast(hexOf(theme.palette.primary.main), ink === 'onWash' ? washes : flat(mode), 4.5, ABSOLUTE_INK);
        const plain = variant === 'caption' ? quieter(typed) : typed;
        expect(lowest(drawn, fill)).toBeGreaterThanOrEqual(Math.min(7, lowest(plain, fill)) - 0.01);
        if (lowest(page, fill) >= 7.1) expect(drawn).toBe(page);
        // A dialog opened from the fill reads the same theme, and stands on the page.
        expect(lowest(drawn, flat(mode))).toBeGreaterThanOrEqual(4.5);
      },
    );

    it.each(MODES)('draws the words of every role in the one ink a fill takes, where their own does not read on it, %s', (mode) => {
      const { theme, wrap } = themed(mode, {}, PALE);
      const { palette } = theme;
      const role = (name: 'success' | 'danger') => ({ ...(palette as unknown as Record<string, object>)[name], contrastText: '#ffffff' });
      render(wrap(<Respread change={{ palette: { ...palette, success: role('success'), danger: role('danger') } }}><Box bg="primary" dataTestId="fill">{ROLES.map((name) => <Text key={name} color={name} ink="onFill">{name}</Text>)}</Box></Respread>));
      const [fill, drawn] = [[style('fill').backgroundColor], new Set(ROLES.map(inkOfText))];
      expect([...drawn]).toHaveLength(1);
      expect(lowest([...drawn][0] ?? '', fill)).toBeGreaterThanOrEqual(4.5);
    });

    it.each(AT.flatMap(([mode, asked]) => [PALE, DARK].flatMap((brand) => (['body', 'caption'] as const).flatMap((variant) => (['white', 'inverse-opaque', 'danger', 'warning', 'success'] as const).map((bg) => [mode, asked, variant, bg, brand] as const)))))(
      'draws on a fill the ink it draws on the page, where that reads there no lower than the typed one: %s at %s, %s on %s, %o',
      (mode, asked, variant, bg, brand) => {
        const { theme, wrap } = themed(mode, { contrast: { text: asked } }, brand);
        render(wrap(<><Text variant={variant} color="primary" ink="onPage">outside</Text><Box bg={bg} dataTestId="fill"><Text variant={variant} color="primary" ink="onPage">on it</Text></Box></>));
        const fill = [style('fill').backgroundColor];
        const near = holdContrast(hexOf(theme.palette.primary.main), flat(mode), 4.5, ABSOLUTE_INK);
        const typed = variant === 'caption' ? quieter(near) : near;
        const page = inkOfText('outside');
        expect(inkOfText('on it') === page || lowest(page, fill) < Math.min(asked, lowest(typed, fill))).toBe(true);
      },
    );

    it.each(MODES.flatMap((mode) => LAYERS.flatMap((layer) => [undefined, PALE, DARK].map((brand) => [mode, layer, brand] as const))))(
      'reads the ink named for a fill on the layer laid over it, no lower than the typed one, and leaves a plain word as typed: %s, %o, %o',
      (mode, layer, brand) => {
        const { theme, wrap } = themed(mode, {}, brand);
        const fills = theme.palette as unknown as Record<string, { contrastText: string }>;
        const under = (role: string) => (['main', ...NAMED] as const).map((ink) => <Text key={ink} color={role} ink={ink}>{`${role} ${ink}`}</Text>);
        render(wrap(<>
          {ROLES.map((bg) => (
            <Box key={bg} bg={bg} dataTestId={bg}>
              <Text color={bg}>{`${bg} straight`}</Text>
              <Box {...layer} dataTestId={`${bg} layer`}>{under(bg)}<Box bg="paper"><Text color={bg} ink="onFill">{`${bg} paper`}</Text></Box></Box>
            </Box>
          ))}
          {ROLES.map((bg) => <Text key={bg} color={bg} ink="onFill">{`${bg} outside`}</Text>)}
        </>));
        for (const bg of ROLES) {
          const seen = [inkOn(style(`${bg} layer`).backgroundColor, style(bg).backgroundColor)];
          for (const ink of NAMED) expect(lowest(inkOfText(`${bg} ${ink}`), seen), `${bg} ${ink}`).toBeGreaterThanOrEqual(Math.max(4.5, lowest((fills[bg] ?? fills.error)?.contrastText ?? '', seen)));
          expect(inkOfText(`${bg} main`)).toBe(inkOfText(`${bg} straight`));
          expect(inkOfText(`${bg} paper`)).toBe(inkOfText(`${bg} outside`));
        }
      },
    );

    it.each(NAMED)('reads %s on the ground of a gradient Card inside a filled Box, not on the fill around it', (ink) => {
      const { wrap } = themed('light', {}, DARK);
      const card = ['#f2f4f7', '#ffffff'];
      render(wrap(<Box bg="primary"><Respread change={{ grounds: card, typedOn: card }}><Text color="primary" ink={ink}>word</Text></Respread></Box>));
      expect(lowest(inkOfText('word'), card)).toBeGreaterThanOrEqual(4.5);
    });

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

    it.each(MODES.flatMap((mode) => [PALE, DARK].flatMap((brand) => NAMED.map((ink) => [mode, ink, brand] as const))))(
      'reads the fill around under a host theme with a palette of its own, and the page again on a paper inside it: %s, %s, %o',
      (mode, ink, brand) => {
        const { theme, wrap } = themed(mode, {}, brand);
        const change = { palette: { ...theme.palette, secondary: theme.palette.primary } };
        const word = (at: string, named: string = ink) => <Text color="primary" ink={named}>{at}</Text>;
        render(wrap(
          <Box bg="primary" dataTestId="fill">
            {word('straight')}
            {word('typed', 'main')}
            <Respread change={change}>
              {word('own palette')}
              {(['main', 'onPage', 'onWash'] as const).map((named) => <React.Fragment key={named}>{word(`dialog ${named}`, named)}</React.Fragment>)}
              <Box bg="paper">{word('paper')}<Respread change={{ contrast: { text: 7 } }}>{word('deeper')}</Respread></Box>
              <Box bg="danger" dataTestId="nested">{word('nested')}<Box bg="paper">{word('back')}</Box></Box>
            </Respread>
          </Box>,
        ));
        expect(inkOfText('own palette')).toBe(inkOfText('straight'));
        expect(lowest(inkOfText('own palette'), [style('fill').backgroundColor])).toBeGreaterThanOrEqual(4.5);
        expect(lowest(inkOfText('nested'), [style('nested').backgroundColor])).toBeGreaterThanOrEqual(4.5);
        // A word that names no ground stays as typed there too: moved for the page, a pale one is lost on a dark fill.
        expect(inkOfText('dialog main')).toBe(inkOfText('typed'));
        // What a dialog opened there writes on its own paper reads the same theme as the words on the fill.
        for (const at of ['paper', 'back', 'dialog onPage', 'dialog onWash']) expect(lowest(inkOfText(at), flat(mode)), at).toBeGreaterThanOrEqual(4.5);
        expect(lowest(inkOfText('deeper'), flat(mode))).toBeGreaterThanOrEqual(7);
      },
    );

    it.each(MODES.flatMap((mode) => [PALE, DARK].flatMap((brand) => Object.keys(fresh).map((way) => [mode, way, brand] as const))))(
      'reads the fill around under a theme put in the place of the one there, and the page on a paper or with no fill: %s, %s, %o',
      (mode, way, brand) => {
        const { wrap } = themed(mode, {}, brand);
        const own = themed(mode, {}, { primary: brand.primary, secondary: '#8a5a00' }).theme;
        const words = (at: string) => (['main', 'onPage', ...NAMED] as const).map((ink) => <Text key={ink} color="primary" ink={ink}>{`${ink} ${at}`}</Text>);
        const under = (children: React.ReactNode) => fresh[way]?.(own, children);
        render(wrap(
          <>
            {under(<>{words('outside')}<Box bg="primary" dataTestId="own">{words('own box')}</Box></>)}
            <Box bg="primary" dataTestId="fill">
              {words('typed')}
              {under(<>{words('fresh')}<Box bg="paper">{words('paper')}</Box><Box bg="danger" dataTestId="nested">{words('nested')}</Box></>)}
            </Box>
            <Box bg="paper">{under(words('on paper'))}</Box>
          </>,
        ));
        for (const ink of NAMED) {
          expect(inkOfText(`${ink} fresh`)).toBe(inkOfText(`${ink} typed`));
          expect(inkOfText(`${ink} fresh`)).toBe(inkOfText(`${ink} own box`));
          expect(lowest(inkOfText(`${ink} fresh`), [style('fill').backgroundColor])).toBeGreaterThanOrEqual(4.5);
          expect(lowest(inkOfText(`${ink} nested`), [style('nested').backgroundColor])).toBeGreaterThanOrEqual(4.5);
        }
        expect(inkOfText('main fresh')).toBe(inkOfText('main typed'));
        for (const ink of ['main', 'onPage', ...NAMED]) {
          expect(lowest(inkOfText(`${ink} outside`), flat(mode)), ink).toBeGreaterThanOrEqual(4.5);
          for (const at of ['paper', 'on paper']) expect(inkOfText(`${ink} ${at}`), `${ink} ${at}`).toBe(inkOfText(`${ink} outside`));
        }
      },
    );

    it.each(opened.flatMap(([name, open]) => MODES.flatMap((mode) => ['the theme around', ...Object.keys(fresh)].map((way) => [name, mode, way, open] as const))))(
      'reads the page in a %s opened from a filled Box: %s, under %s',
      async (_name, mode, way, open) => {
        const { theme, wrap } = themed(mode, {}, mode === 'light' ? PALE : DARK);
        const words = (at: string) => <>{(['main', ...NAMED] as const).map((ink) => <Text key={ink} color="primary" ink={ink}>{`${ink} ${at}`}</Text>)}</>;
        const inside = open(words('opened'));
        render(wrap(<>{words('outside')}<Box bg="primary">{fresh[way]?.(theme, inside) ?? inside}</Box></>));
        const pressed = screen.queryByText('press');
        if (pressed) for (const event of ['mouseEnter', 'contextMenu', 'click'] as const) fireEvent[event](pressed);
        await screen.findByText('main opened');
        for (const ink of ['main', ...NAMED]) expect(inkOfText(`${ink} opened`), ink).toBe(inkOfText(`${ink} outside`));
      },
    );

    it.each(MODES)('reads its own ground, never the filled Box around, in a toast card and keeps the fill in a FixedLayer with no surface, %s', (mode) => {
      const { wrap } = themed(mode, {}, mode === 'light' ? PALE : DARK);
      const words = (at: string) => ROLES.flatMap((role) => NAMED.map((ink) => <Text key={role + ink} color={role} ink={ink}>{`${role} ${ink} ${at}`}</Text>));
      render(wrap(
        <>
          <ToastSurface>{words('alone')}</ToastSurface>
          <Box bg="primary">{words('typed')}<ToastSurface>{words('toast')}</ToastSurface><FixedLayer disablePortal>{words('layer')}</FixedLayer></Box>
        </>,
      ));
      for (const role of ROLES) for (const ink of NAMED) {
        expect(inkOfText(`${role} ${ink} toast`)).toBe(inkOfText(`${role} ${ink} alone`));
        expect(lowest(inkOfText(`${role} ${ink} toast`), [paintedUnder(`${role} ${ink} toast`)]), `${role} ${ink}`).toBeGreaterThanOrEqual(4.5);
        expect(inkOfText(`${role} ${ink} layer`)).toBe(inkOfText(`${role} ${ink} typed`));
      }
    });

    it.each([{ variant: 'glass' }, { variant: 'section' }, { variant: 'gradient' }, { accent: 'error', surface: 'transparent' }])(
      'reads the filled Box around still in a Card that paints no paper: %o',
      (look) => {
        const { wrap } = themed('light', {}, PALE);
        const words = (at: string) => (['main', ...NAMED] as const).map((ink) => <Text key={ink} color="primary" ink={ink}>{`${ink} ${at}`}</Text>);
        render(wrap(<Box bg="danger">{words('around')}<Card {...look}>{words('carded')}</Card></Box>));
        for (const ink of ['main', ...NAMED]) expect(inkOfText(`${ink} carded`), ink).toBe(inkOfText(`${ink} around`));
      },
    );

    it.each(MODES.flatMap((mode) => (['page', 'fill'] as const).flatMap((from) => (['Tooltip', 'InteractiveTooltip'] as const).flatMap((name) => (['default', 'light', 'dark'] as const).map((variant) => [name, variant, mode, from] as const)))))(
      'reads onFill and onSolid on the bubble of a %s, %s, %s, opened from the %s',
      (name, variant, mode, from) => {
        const { wrap } = themed(mode, {}, mode === 'light' ? PALE : DARK);
        const words = <>{ROLES.flatMap((role) => NAMED.map((ink) => <Text key={role + ink} color={role} ink={ink}>{`${role} ${ink}`}</Text>))}</>;
        const trigger = <button type="button">press</button>;
        const tip = name === 'Tooltip'
          ? <Tooltip open variant={variant} title={words}>{trigger}</Tooltip>
          : <InteractiveTooltip clickable variant={variant} pinnedContent={words} hoverContent="h">{trigger}</InteractiveTooltip>;
        render(wrap(from === 'fill' ? <Box bg="primary">{tip}</Box> : tip));
        fireEvent.click(screen.getByText('press'));
        for (const role of ROLES) for (const ink of NAMED) expect(lowest(inkOfText(`${role} ${ink}`), [paintedUnder(`${role} ${ink}`)]), `${role} ${ink}`).toBeGreaterThanOrEqual(4.5);
      },
    );
  });
}
