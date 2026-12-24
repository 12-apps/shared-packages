/**
 * WHAT A PART WRITES ON THE SURFACE AROUND IT (FUT-8028), the same for the web and the native build: a gradient
 * Card or a Box a role fills. A part with no paper reads on that surface, under its own washes; a part with a
 * paper of its own is drawn as on the page.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { PT_BR_CATEGORY_SELECT_COPY as copy } from '../../../pt-BR';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { tintOf } from '../../../tokens/declared-role';
import { inkOn } from '../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../tokens/theme';
import { FLEET, FLEET_COPY } from '../../data-display/FleetMap/FleetMap.fixtures';
import { cardGradient } from '../../layout/Card/Card.gradient';

type Any = React.ComponentType<Record<string, unknown>>;

export interface SurfaceParts {
  /** The prop a layout part takes its test id by. */
  id: string;
  /** The roles this build's gradient Card runs through. */
  stops: readonly ('primary' | 'secondary')[];
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
  Box: Any;
  Card: Any;
  CategorySelect: Any;
  FleetRoster: Any;
  FormControl: Any;
  FormLabel: Any;
  FormMessage: Any;
  Notice: Any;
  Button: Any;
}

const noop = (): void => undefined;
const OPTIONS = [{ id: 'a', name: 'Alfa' }, { id: 'b', name: 'Beta' }];
const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['a green brand, light', { palette: { primary: '#0E9F6E' } }],
  ['a green brand, dark', { mode: 'dark', palette: { primary: '#0E9F6E' } }],
];
const SURFACES = ['gradient Card', 'inverse Box', 'primary Box'] as const;
type Surface = (typeof SURFACES)[number];

/** Its own words, and the dot the roster marks a freshness with. */
const isWord = (node: Element): boolean => [...node.childNodes].some((child) => child.nodeType === 3 && Boolean(child.textContent?.trim()));
const isDot = (node: Element): boolean => Boolean(node.getAttribute('data-testid')?.endsWith('-dot'));
/** The colour `node` writes in: jsdom leaves the word `inherit` where a style names it. */
const inkOf = (node: Element): string => {
  const { color } = getComputedStyle(node);
  return color === 'inherit' && node.parentElement ? inkOf(node.parentElement) : color;
};
/** The trigger's count stands on the brand's own fill, a pair the theme gives, not on the surface. */
const isCount = (node: Element): boolean => /^\d+$/.test(node.textContent ?? '');
const isPainted = (color: string): boolean => color !== '' && color !== 'transparent' && color !== 'rgba(0, 0, 0, 0)';

/** The colours behind `node`: the surface's, under every background from there to it. */
const groundsUnder = (node: Element, root: Element, behind: readonly string[]): string[] => {
  const layers: string[] = [];
  for (let at: Element | null = isDot(node) ? node.parentElement : node; at && at !== root; at = at.parentElement) {
    const color = getComputedStyle(at).backgroundColor;
    if (isPainted(color)) layers.unshift(color);
  }
  return behind.map((ground) => layers.reduce((under, layer) => inkOn(layer, under), ground));
};

export function describeWordsOnASurface(name: string, parts: SurfaceParts): void {
  const { id, stops, Provider, Box, Card, CategorySelect, FleetRoster, FormControl, FormLabel, FormMessage, Notice, Button } = parts;
  const named = (value: string): Record<string, string> => ({ [id]: value });
  const show = (ui: UiTheme, part: React.ReactNode, surface: Surface | 'page'): void => {
    cleanup();
    const inner = <div data-testid="root">{part}</div>;
    const placed = {
      page: inner,
      'gradient Card': <Card variant="gradient" interactive>{inner}</Card>,
      'inverse Box': <Box bg="inverse" {...named('box')}>{inner}</Box>,
      'primary Box': <Box bg="primary" {...named('box')}>{inner}</Box>,
    }[surface];
    render(<Provider theme={ui}>{placed}</Provider>);
  };
  const behind = (ui: UiTheme, surface: Surface): string[] => {
    if (surface !== 'gradient Card') return [getComputedStyle(screen.getByTestId('box')).backgroundColor];
    const { rest, hover } = cardGradient(ui, stops.map((role) => ui.palette[role]), true);
    return [...rest, ...hover];
  };

  /** Each word and dot of the part that reads lower than `least` allows, by its ratio there. */
  const lowOnes = (ui: UiTheme, surface: Surface, least: (seen: (ink: string) => number, node: Element) => number): string[] => {
    const root = screen.getByTestId('root');
    const marks = [...root.querySelectorAll('*')].filter((node) => (isWord(node) && !isCount(node)) || isDot(node));
    expect(marks.length).toBeGreaterThan(0);
    return marks.flatMap((node) => {
      const grounds = groundsUnder(node, root, behind(ui, surface));
      const seen = (ink: string): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));
      const now = seen(isDot(node) ? getComputedStyle(node).backgroundColor : inkOf(node));
      // White or black always makes 4.5 on one colour, not on every stop at once: then the better of the two is all there is.
      const best = Math.max(seen('#fff'), seen('#000'));
      return now >= Math.min(least(seen, node), best) - 0.02 ? [] : [`${node.getAttribute('data-testid') ?? node.textContent}: ${now.toFixed(2)}`];
    });
  };

  const NO_PAPER: [string, React.ReactElement][] = [
    ['CategorySelect with one chosen', <CategorySelect key="1" copy={copy} options={OPTIONS} value={['a']} onChange={noop} dataTestId="part" />],
    ['CategorySelect with two chosen', <CategorySelect key="2" copy={copy} multiple options={OPTIONS} value={['a', 'b']} onChange={noop} dataTestId="part" />],
    ['CategorySelect with none', <CategorySelect key="0" copy={copy} options={OPTIONS} value={[]} onChange={noop} dataTestId="part" />],
    ['FleetRoster', <FleetRoster key="f" units={FLEET} copy={FLEET_COPY} selectedId="ana" onSelect={noop} laggingAfterSeconds={60} staleAfterSeconds={300} loading={false} testId="part" onKeyDown={noop} />],
    ['Form label and hint', <FormControl key="h"><FormLabel>rótulo</FormLabel><FormMessage>dica</FormMessage></FormControl>],
    ['Button filling', <Button key="p" progress={{ fraction: 0.62, label: 'Enviando' }}>Salvar</Button>],
    ['Button full', <Button key="q" progress={{ fraction: 1, label: 'Enviando' }}>Salvar</Button>],
  ];
  const ERROR = <FormControl error><FormLabel error required>rótulo</FormLabel><FormMessage error>mensagem</FormMessage></FormControl>;
  const NOTICES: [string, React.ReactElement][] = [
    ['blocked', <Notice key="b" status="blocked" title="título" description="texto" stepsToggleLabel="como" steps={['um']} defaultStepsOpen />],
    ['off', <Notice key="d" status="disabled" title="título" description="texto" enableLabel="ligar" onEnable={noop} />],
  ];

  describe(`what a part writes on the surface around it (${name})`, () => {
    afterEach(cleanup);

    describe.each(THEMES)('%s', (_theme, options) => {
      const ui = createUiTheme(options);
      const { text, nonText } = ui.contrast;
      const DOTS = { 'part-ana-dot': tintOf(ui.palette.success), 'part-bruno-dot': tintOf(ui.palette.warning), 'part-ale-dot': ui.palette.text.disabled };

      it.each(NO_PAPER)('%s reads on a gradient Card', (_part, node) => {
        show(ui, node, 'gradient Card');
        // A dot, in a role or in the faint disabled ink, reads at the theme's number or no lower than that colour as typed did there.
        expect(
          lowOnes(ui, 'gradient Card', (seen, at) => (isDot(at) ? Math.min(nonText, seen(DOTS[at.getAttribute('data-testid') as keyof typeof DOTS])) : text)),
        ).toEqual([]);
      });

      it.each(['inverse Box', 'primary Box'] as const)('the accent of a CategorySelect and a filling Button read on a %s', (surface) => {
        for (const [part, node] of NO_PAPER.filter(([title]) => /CategorySelect|Button/.test(title))) {
          show(ui, node, surface);
          expect(lowOnes(ui, surface, () => text), part).toEqual([]);
        }
      });

      it.each(SURFACES)('a Form error reads on a %s, on a light Box no lower than the role as typed', (surface) => {
        show(ui, ERROR, surface);
        const typed = tintOf(ui.palette.danger);
        const asTyped = ui.mode === 'light' && surface !== 'gradient Card';
        expect(lowOnes(ui, surface, (seen) => (asTyped ? Math.min(text, seen(typed)) : text))).toEqual([]);
      });

      it.each(SURFACES.flatMap((surface) => NOTICES.map(([status, node]) => [status, surface, node] as const)))('a %s notification notice is the page drawing on a %s', (_status, surface, node) => {
        const look = (): string[] =>
          [...screen.getByTestId('root').querySelectorAll('*')].filter(isWord).map((at) => `${at.textContent} ${inkOf(at)} ${getComputedStyle(at).backgroundColor}`);
        show(ui, node, 'page');
        const page = look();
        show(ui, node, surface);
        expect(look()).toEqual(page);
      });
    });
  });
}
