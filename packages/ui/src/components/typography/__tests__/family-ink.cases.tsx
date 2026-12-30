import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import type { UiContrastOptions } from '../../../tokens/contrast.core';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { NavigationProvider } from '../../navigation/Link/navigation-context';
import type { codeInk } from '../Code/Code.inks';

/** One invented palette per scheme. By day the muted ink reads under 4.5:1 on `sunken`; by night on `raised`. */
export const SCHEMES = {
  light: { page: '#f7f7f5', paper: '#ffffff', raised: '#fbfbf9', sunken: '#e4e4de', body: '#1c211b', muted: '#6b6f6a', primary: '#b4552e' },
  dark: { page: '#121412', paper: '#1d201c', raised: '#3a3f39', sunken: '#0c0d0c', body: '#f0f2ef', muted: '#8a908a', primary: '#a04a26' },
} as const;

export type Mode = keyof typeof SCHEMES;

/** What a theme states beside its palette, laid over the built one: the contrast it asks for and its surfaces. */
export interface Stated {
  contrast?: UiContrastOptions;
  uiSurfaces?: { raised?: string; sunken?: string };
}

interface Role {
  main: string;
  light: string;
  dark: string;
  contrastText: string;
}

/** A brand's two colours, as its owner types them. */
export interface Brand {
  primary: string;
  secondary: string;
}

/** The theme a renderer built, as far as these cases read it. */
export interface Built {
  palette: Parameters<typeof codeInk>[0]['palette'] & {
    primary: Role;
    secondary: Role;
    warning: Role;
    info: Role;
    background: { default: string; paper: string };
    action: { hover: string; selected: string };
  };
}

/** A router that goes nowhere: a link draws only under one. */
export const HERE = { useNavigate: () => () => undefined, useLocation: () => ({ pathname: '/', search: '', hash: '' }), useParams: () => ({}), useHref: String };

export type Part = (props: Record<string, unknown>) => React.ReactNode;

/** The colours of a theme a part may lay see-through. */
export interface Washes {
  primary: { main: string };
  secondary: { main: string };
  action: { disabledBackground: string };
}
/** A part by name, how it is drawn, and every colour it may lay under its words. */
export type SeenThrough = [name: string, draw: (words: React.ReactNode) => React.ReactElement, under: (mode: Mode, palette: Washes) => string[]];

/** A renderer's components, and its provider over the theme of `mode`. `inner` nests a second scheme spread over the first. */
export interface Renderer {
  parts: Record<'Text' | 'Paragraph' | 'Heading' | 'Link' | 'Code' | 'Blockquote' | 'Box', unknown>;
  themed: (mode: Mode, stated: Stated, brand?: Brand) => { theme: Built; wrap: (children: React.ReactNode) => React.ReactElement };
  /** A theme a host spreads over the one it receives, whatever that is, with `change` laid over it. */
  Respread: (props: { change: object; children: React.ReactNode }) => React.JSX.Element;
  /** The ways a host puts a theme of its own in the place of the one around it. */
  fresh: Record<string, (theme: Built, children: React.ReactNode) => React.ReactElement>;
  /** What opens over the page from wherever it is written. */
  overlays: Record<'Card' | 'Dialog' | 'AlertDialog' | 'StackedModal' | 'Drawer' | 'DropdownMenu' | 'ContextMenu' | 'Popover' | 'HoverCard' | 'Sheet' | 'Modal' | 'UsableModal' | 'Tooltip' | 'InteractiveTooltip' | 'FixedLayer' | 'ToastSurface' | 'Accordion' | 'AccordionSummary' | 'AccordionDetails' | 'Panel' | 'SettingCard' | 'Sidebar' | 'Alert' | 'StatCard' | 'AppHeader' | 'TableFilter' | 'DataGrid' | 'Table' | 'Carousel' | 'Button' | 'Toggle' | 'HeaderButton', unknown>;
  /** What this renderer alone paints as the page's paper. */
  papers: [string, (words: React.ReactNode) => React.ReactElement][];
  /** What this renderer alone lays over what lies around, and does not describe. */
  veils: [string, (words: React.ReactNode) => React.ReactElement][];
  /** The parts only this renderer draws see-through and says so. */
  glazed: SeenThrough[];
  /** What this renderer alone fills with something it does not describe. */
  fills: [string, (words: React.ReactNode) => React.ReactElement][];
  /** A scope of the other scheme inside `mode`, carrying what the host stated for `mode`. */
  nested: (mode: Mode, stated: Stated, children: React.ReactNode) => React.ReactElement;
}

const surfacesOf = (mode: Mode) => ({ raised: SCHEMES[mode].raised, sunken: SCHEMES[mode].sunken });
const groundsOf = (mode: Mode): string[] => [SCHEMES[mode].page, SCHEMES[mode].paper, SCHEMES[mode].raised, SCHEMES[mode].sunken];
export const over = (wash: number, color: string, ground: string): string => {
  const part = (hex: string, at: number): number => Number.parseInt(hex.slice(at, at + 2), 16);
  return `rgb(${[1, 3, 5].map((at) => part(color, at) * wash + part(ground, at) * (1 - wash)).map(Math.round).join(', ')})`;
};
export const hexOf = (rgb: string): string =>
  rgb.startsWith('#') ? (rgb.length === 4 ? `#${[...rgb.slice(1)].map((digit) => digit + digit).join('')}` : rgb) : `#${(rgb.match(/[\d.]+/gu) ?? []).slice(0, 3).map((n) => Math.round(Number(n)).toString(16).padStart(2, '0')).join('')}`;

export const style = (id = 'it'): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));
/** The colour a word is drawn in: its own element's, or the one it inherits. */
export const inkOfText = (words: string): string => {
  const colorAt = (element: Element | null): string => {
    const { color } = getComputedStyle(element ?? document.body);
    return color === 'inherit' && element !== null ? colorAt(element.parentElement) : color;
  };
  return colorAt(screen.getByText(words));
};
export const lowest = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));

const ASKED = [
  ['light', 4.5],
  ['light', 7],
  ['dark', 4.5],
  ['dark', 7],
] as const;

/** Run by the web and the native twin, each with its own components (FUT-8230). */
export function familyInkCases({ parts, themed, nested }: Renderer): void {
  const { Text, Paragraph, Heading, Link, Code, Blockquote, Box } = parts as Record<keyof Renderer['parts'], Part & React.FC<Record<string, unknown>>>;
  const at = (mode: Mode, text: number, more: Stated = { uiSurfaces: surfacesOf(mode) }) => themed(mode, { contrast: { text }, ...more });

  describe('the Text family takes its ink from the theme\'s contrast (FUT-8230)', () => {
    it.each(ASKED)('reads secondary on the sunken surface, and on page, paper and raised, %s at %s', (mode, asked) => {
      const { wrap } = at(mode, asked);
      render(wrap(<Text color="secondary" dataTestId="it">Fechada</Text>));
      expect(lowest(style().color, groundsOf(mode))).toBeGreaterThanOrEqual(asked);
    });

    it.each(['light', 'dark'] as const)('leaves secondary byte for byte where the theme states no surface, %s', (mode) => {
      render(at(mode, 4.5, {}).wrap(<Text color="secondary" dataTestId="it">Fechada</Text>));
      expect(hexOf(style().color)).toBe(SCHEMES[mode].muted);
    });

    it.each(ASKED)('draws each member\'s ink at the number on every surface, %s at %s', (mode, asked) => {
      const { wrap } = at(mode, asked);
      render(wrap(<>
        <Text color="primary">texto</Text>
        <Paragraph color="secondary">parágrafo</Paragraph>
        <Heading color="primary">título</Heading>
        <NavigationProvider binding={HERE}>
          <Link to="/a" color="primary">atalho</Link>
        </NavigationProvider>
      </>));
      for (const words of ['texto', 'parágrafo', 'título', 'atalho']) {
        expect(lowest(inkOfText(words), groundsOf(mode)), words).toBeGreaterThanOrEqual(asked);
      }
    });

    it.each(ASKED)('draws inline code and a quote at the number on their own washes, %s at %s', (mode, asked) => {
      const { theme, wrap } = at(mode, asked);
      render(wrap(<>
        <Code variant="inline">pnpm</Code>
        <Text variant="code" color="primary">npx</Text>
        <Blockquote variant="bordered" color="primary" author="Ana" source="Livro">citação</Blockquote>
      </>));
      const washed = (share: number): string[] => groundsOf(mode).map((ground) => over(share, hexOf(theme.palette.primary.main), ground));
      expect(lowest(inkOfText('pnpm'), washed(0.08))).toBeGreaterThanOrEqual(asked);
      expect(lowest(inkOfText('npx'), washed(0.08))).toBeGreaterThanOrEqual(asked);
      expect(lowest(inkOfText('citação'), washed(0.03))).toBeGreaterThanOrEqual(asked);
      expect(lowest(inkOfText('Livro'), washed(0.03))).toBeGreaterThanOrEqual(asked);
    });

    it.each(ASKED)('fades a caption in its ink and never on the element, for any colour, %s at %s', (mode, asked) => {
      const { wrap } = at(mode, asked);
      render(wrap(<>
        {(['neutral', 'secondary', 'primary'] as const).flatMap((color) => [
          <Text key={color} variant="caption" color={color} dataTestId={color}>faded</Text>,
          <Text key={`${color}-full`} variant="caption" fade={false} color={color} dataTestId={`${color}-full`}>full</Text>,
          <Text key={`${color}-body`} color={color} dataTestId={`${color}-body`}>body</Text>,
        ])}
      </>));
      for (const color of ['neutral', 'secondary', 'primary']) {
        expect(['', '1'], color).toContain(style(color).opacity);
        expect(lowest(style(color).color, groundsOf(mode)), color).toBeGreaterThanOrEqual(asked);
        expect(style(`${color}-full`).color, color).toBe(style(`${color}-body`).color);
      }
      expect(lowest(style('neutral').color, groundsOf(mode))).toBeLessThan(lowest(style('neutral-full').color, groundsOf(mode)));
    });

    it.each(ASKED)('reads onTint on the lightest and the strongest tint of its colour, %s at %s', (mode, asked) => {
      const { theme, wrap } = at(mode, asked);
      const roles = ['primary', 'warning', 'info'] as const;
      render(wrap(<>{roles.map((color) => <Text key={color} color={color} ink="onTint" dataTestId={color}>1</Text>)}</>));
      for (const color of roles) {
        const tinted = [0.08, 0.18].flatMap((share) => groundsOf(mode).map((ground) => over(share, hexOf(theme.palette[color].main), ground)));
        // A blend is rounded to a byte where it is laid, so a hair under the number is still the number.
        expect(lowest(style(color).color, tinted), color).toBeGreaterThanOrEqual(asked - 0.05);
      }
    });

    it.each(['light', 'dark'] as const)('draws the pair of a painted fill as before, and at the number, %s', (mode) => {
      const { theme, wrap } = at(mode, 4.5);
      render(wrap(<Box bg="primary" bgStep="solid" dataTestId="fill">
        <Text color="primary" ink="onSolid" dataTestId="it">12</Text>
      </Box>));
      const fill = style('fill').backgroundColor;
      const pair = exactSeen(theme.palette.primary.contrastText, fill);
      expect(exactSeen(style().color, fill)).toBeGreaterThanOrEqual(Math.max(4.5, pair >= 4.5 ? pair : 0));
    });

    it('ignores the host\'s light surfaces inside a dark scope, where no ink could read on both', () => {
      render(
        nested(
          'light',
          { uiSurfaces: surfacesOf('light') },
          <>
            <Text dataTestId="body">corpo</Text>
            <Text color="secondary" dataTestId="muted">apoio</Text>
          </>,
        ),
      );
      expect([hexOf(style('body').color), hexOf(style('muted').color)]).toEqual([SCHEMES.dark.body, SCHEMES.dark.muted]);
    });
  });
}
