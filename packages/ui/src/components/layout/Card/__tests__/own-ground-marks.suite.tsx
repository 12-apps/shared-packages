/**
 * MARKS A PART DRAWS ON A GROUND IT PAINTS ITSELF (FUT-8028), the same for the web and the native build: a carousel's
 * arrows and glass frame, a citation and a glass breadcrumb bar read on that ground, over whatever holds them.
 */
import { act, cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from '../../../../tokens/__tests__/measure';
import { blend, decomposeColor } from '../../../../tokens/color';
import { tintOf } from '../../../../tokens/declared-role';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../../tokens/theme';
import { NavigationProvider } from '../../../navigation/Link/navigation-context';

type Any = React.ComponentType<Record<string, unknown>>;

export interface GroundParts {
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
  Box: Any;
  Card: Any;
  Text: Any;
  Carousel: Any;
  CarouselArrows: Any;
  Blockquote: Any;
  Breadcrumbs: Any;
  /** The web build's alone: no native build draws one. */
  WorkflowStep?: Any;
}

export const binding: React.ComponentProps<typeof NavigationProvider>['binding'] = { useHref: (to) => to, useLocation: () => ({ pathname: '/', search: '', hash: '' }), useNavigate: () => () => undefined, useParams: () => ({}) };
export const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['a green brand, light', { palette: { primary: '#0E9F6E' } }],
  ['a green brand, dark', { mode: 'dark', palette: { primary: '#0E9F6E' } }],
];
const SURFACES = ['page', 'primary Box', 'gradient Card'] as const;
const ROLES = ['primary', 'secondary', 'success', 'warning', 'danger'] as const;
type Role = (typeof ROLES)[number];

/** What a computed `var(--x)` stands for: jsdom hands it back unread. */
const read = (style: CSSStyleDeclaration, value: string): string => {
  const name = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
  return name ? style.getPropertyValue(name).trim() : value;
};
/** The colour a mark is drawn in: a native icon writes it on its shapes, everything else inherits it. */
export const inkOf = (node: Element): string => {
  const drawn = [node, ...node.querySelectorAll('svg, path, g')].flatMap((shape) => [shape.getAttribute('fill'), shape.getAttribute('stroke')]).find((paint) => /^(#|rgb)/.test(paint ?? ''));
  if (drawn) return drawn;
  const style = getComputedStyle(node);
  const color = read(style, style.color);
  return color === 'inherit' && node.parentElement ? inkOf(node.parentElement) : color;
};
const alphaOf = (color: string): number => decomposeColor(color).values[3] ?? 1;
/** Every colour that can be seen under `node`: each see-through paint laid over what is behind it. */
export const seenUnder = (node: Element | null, page: string): string[] => {
  if (!node) return [page];
  const style = getComputedStyle(node);
  const { backgroundImage, background } = style;
  const backgroundColor = read(style, style.backgroundColor);
  const image = backgroundImage || background;
  const stops = image.includes('gradient') ? (image.match(/#[0-9a-f]{6}\b|rgba?\([^)]*\)/gi) ?? []) : [];
  const own = stops.length > 0 ? stops : [backgroundColor].filter((color) => !['', 'transparent', 'rgba(0, 0, 0, 0)'].includes(color));
  if (own.length > 0 && own.every((color) => alphaOf(color) === 1)) return own;
  const behind = seenUnder(node.parentElement, page);
  return own.length === 0 ? behind : own.flatMap((color) => behind.map((under) => blend(under, color, alphaOf(color))));
};

const COPY = { previous: 'a', next: 'b', previousSlide: 'a', nextSlide: 'b', goToSlide: () => 'c', slide: () => 'd', showMore: 'e', moreItems: 'f' };
const STEPS = ['um', 'dois', 'tres'].map((title) => ({ title, status: 'pending' }));
const CRUMBS = [{ label: 'inicio', href: '/a' }, { label: 'lojas', href: '/b' }, { label: 'atual' }];

/** Where a mark is, the ink the host typed for it, and whether it is a word or a glyph. */
type Mark = [name: string, find: (root: HTMLElement) => Element | null, typed: (ui: UiTheme, role: Role) => string, kind: 'text' | 'nonText'];
type Row = [part: string, draw: (color: Role) => React.ReactElement, marks: Mark[]];
const svg = (inside: string) => (root: HTMLElement): Element | null => root.querySelector(`${inside} svg`.trim());
const word = (label: string) => (root: HTMLElement): Element | null => Array.from(root.querySelectorAll('*')).filter((node) => node.textContent === label || node.textContent === `— ${label}`).at(-1) ?? null;
const accent = (ui: UiTheme, role: Role): string => tintOf(ui.palette[role]);
const primary = (ui: UiTheme): string => ui.palette.text.primary;
const muted = (ui: UiTheme): string => ui.palette.text.secondary;
/** The circle of the step a flow is on: the number is its word, its rim its mark. */
const step = (at: number) => (root: HTMLElement): Element | null => root.querySelectorAll('[aria-label^="Step "]')[at] ?? null;
const ARROW = '[data-testid="carousel-next-button"]';

/** A flow on its second step: `outlined` writes every number in the page's ink, the others the current one in the role. */
const stepRows = (Flow: Any): Row[] =>
  (['default', 'minimal', 'outlined'] as const).map((variant) => [
    `a workflow, ${variant}`,
    (color) => <Flow steps={STEPS} currentStep={1} color={color} variant={variant} interactive />,
    [
      ['current step', step(1), variant === 'outlined' ? primary : accent, 'text'],
      ...(variant === 'outlined' ? ([['step ahead', step(2), primary, 'text']] as Mark[]) : []),
    ],
  ]);

export function describeOwnGroundMarks(name: string, parts: GroundParts): void {
  const { Provider, Box, Card, Text, Carousel, CarouselArrows, Blockquote, Breadcrumbs, WorkflowStep } = parts;
  const items = ['1', '2'].map((id) => ({ id, content: <><Text>{`texto ${id}`}</Text><Text color="secondary">{`apoio ${id}`}</Text></> }));

  const DRAWN: Row[] = [
    ['a Carousel', (color) => <Carousel copy={COPY} items={items} color={color} />, [['arrow', svg(ARROW), accent, 'nonText']]],
    ['a glass Carousel', (color) => <Carousel copy={COPY} items={items} color={color} variant="glass" />, [['arrow', svg(ARROW), accent, 'nonText'], ['words', word('texto 1'), primary, 'text'], ['muted words', word('apoio 1'), muted, 'text']]],
    ['arrows on a surface', (color) => <CarouselArrows copy={COPY} color={color} variant="surface" onPrev={() => undefined} onNext={() => undefined} />, [['arrow', svg(ARROW), primary, 'nonText']]],
    ['a citation', (color) => <Blockquote variant="citation" color={color} author="autora" source="fonte">palavra</Blockquote>, [['mark', svg(''), accent, 'nonText'], ['words', word('palavra'), primary, 'text'], ['author', word('autora'), primary, 'text'], ['source', word('fonte'), muted, 'text']]],
    ['a glass breadcrumb bar', (color) => <Breadcrumbs variant="glass" separatorType="arrow" copy={COPY} color={color} items={CRUMBS} />, [['separator', svg('[data-testid="breadcrumbs"]'), (ui, role) => (name === 'native' ? accent(ui, role) : muted(ui)), 'nonText'], ['crumb', word('lojas'), muted, 'text'], ['current', word('atual'), (ui) => accent(ui, 'primary'), 'text']]],
    ...(WorkflowStep ? stepRows(WorkflowStep) : []),
  ];

  describe(`marks on a ground a part paints (${name})`, () => {
    afterEach(cleanup);

    describe.each(THEMES)('%s', (_theme, options) => {
      const ui = createUiTheme(options);
      it.each(SURFACES.flatMap((surface) => DRAWN.map(([part, draw, marks]) => [part, surface, draw, marks] as const)))('%s, %s', async (_part, surface, draw, marks) => {
        const low: string[] = [];
        for (const role of ROLES) {
          const drawn = draw(role);
          const placed = { page: drawn, 'primary Box': <Box bg="primary">{drawn}</Box>, 'gradient Card': <Card variant="gradient" interactive>{drawn}</Card> }[surface];
          const { container } = render(<NavigationProvider binding={binding}><Provider theme={ui}>{placed}</Provider></NavigationProvider>);
          await act(async () => {});
          for (const [mark, find, typedInk, kind] of marks) {
            const node = find(container);
            expect(node, mark).not.toBeNull();
            const ground = seenUnder(node, ui.palette.background.default);
            const seen = (ink: string): number => Math.min(...ground.map((under) => exactSeen(ink, under)));
            const typed = seen(typedInk(ui, role));
            const now = seen(inkOf(node!));
            if (now < Math.min(ui.contrast[kind], typed) - 0.02) low.push(`${role} ${mark} ${now.toFixed(2)} (typed ${typed.toFixed(2)})`);
          }
          cleanup();
        }
        expect(low.join('; ')).toBe('');
      });
    });
  });
}
