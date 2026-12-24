/**
 * WHAT READS ON A BOX A ROLE FILLS (FUT-8028), the same for the web and the native build:
 * the box paints its role as typed and hands that ground down, so what it holds reads no lower
 * than on the fill as typed, and a paper inside is the page again.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { alpha } from '../../../../tokens/color';
import { declaredPair, tintOf } from '../../../../tokens/declared-role';
import { inkOn, worstRatio } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../../tokens/theme';

type Any = React.ComponentType<Record<string, unknown>>;

export interface RoleFillParts {
  /** The prop a part takes its test id by. */
  id: string;
  Box: Any;
  Text: Any;
  AnimatedIcon: Any;
  Button: Any;
  Card: Any;
  Portal: Any;
  /** Whether a word on a paper inside the fill is held at `text` there, where the page would hold it as a mark. */
  holdsWordsOnPaper?: boolean;
  /** The child an icon is given. */
  glyph: React.ReactNode;
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
}

const THEMES: Record<string, UiThemeOptions> = {
  light: {},
  dark: { mode: 'dark' },
  'light at 7': { contrast: { text: 7 } },
  'dark at 7': { mode: 'dark', contrast: { text: 7 } },
  'a see-through brand at 7': { contrast: { text: 7 }, palette: { primary: 'rgba(21, 101, 192, 0.4)' } },
  'a pale brand': { palette: { primary: '#A7F3D0', secondary: '#FDE68A' } },
  'a navy brand, dark': { mode: 'dark', palette: { primary: '#1E3A8A' } },
};
const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const TEXT_INKS = ['neutral', 'secondary', 'primary', 'success', 'warning', 'info', 'danger'] as const;

const colorOf = (id: string): string => getComputedStyle(screen.getByTestId(id)).color;

/** The ink of each reading as the theme was given it. */
const typedInks = (theme: UiTheme): Record<string, string> => ({
  ...Object.fromEntries(TEXT_INKS.map((ink) => [ink, declaredPair(theme.palette[ink]).main])),
  neutral: theme.palette.text.primary,
  secondary: theme.palette.text.secondary,
});

export function describeRoleFill(name: string, { id, Box, Text, AnimatedIcon, Button, Card, Portal, glyph, holdsWordsOnPaper = false, Provider }: RoleFillParts): void {
  const named = (value: string): Record<string, string> => ({ [id]: value });
  const show = (theme: UiTheme, children: React.ReactNode): void => {
    cleanup();
    render(<Provider theme={theme}>{children}</Provider>);
  };
  const texts = TEXT_INKS.map((ink) => (
    <Text key={ink} color={ink} {...named(ink)}>
      a
    </Text>
  ));
  const icon = (
    <AnimatedIcon variant="none" aria-label="a" {...named('icon')}>
      {glyph}
    </AnimatedIcon>
  );

  describe(`a Box a role fills (${name})`, () => {
    afterEach(cleanup);

    // On a gradient Card a see-through fill shows the stops, which `surface-theme` reads; here it lies on the page.
    const cases = Object.entries(THEMES).flatMap(([title, options]) =>
      ['the page', 'a gradient Card'].filter((on) => on === 'the page' || !title.startsWith('a see-through')).map((on) => [title, on, options] as const),
    );
    it.each(cases)('%s, on %s: text and a bare icon hold there, or read no lower than on the fill as typed', (_theme, on, options) => {
      const placed = (box: React.ReactNode): React.ReactNode => (on === 'the page' ? box : <Card variant="gradient">{box}</Card>);
      const theme = createUiTheme(options);
      const { text, nonText } = theme.contrast;
      const page = theme.palette.background.default;
      const typed = typedInks(theme);
      const low: string[] = [];
      for (const role of ROLES) {
        show(theme, placed(<Box bg={role} {...named('box')}>{texts}<Text color={role} ink="onFill" {...named('onFill')}>a</Text></Box>));
        const now = inkOn(getComputedStyle(screen.getByTestId('box')).backgroundColor, page);
        const was = inkOn(tintOf(theme.palette[role]), page);
        expect(alpha(now, 1), `the fill of ${role}`).toBe(alpha(was, 1));
        // White or black always makes 4.5 on one colour; at 7 the better of the two is all there is.
        const best = Math.max(...['#ffffff', '#000000', colorOf('onFill')].map((ink) => worstRatio(ink, [now], text)));
        // `Text` names the body and the muted ink `neutral` and `secondary`: those are no role's.
        if (role !== 'neutral' && role !== 'secondary') expect(worstRatio(colorOf('onFill'), [now], text), `onFill on ${role}`).toBeGreaterThanOrEqual(Math.min(text, best) - 0.02);
        for (const ink of TEXT_INKS) {
          const before = Math.min(text, worstRatio(typed[ink] as string, [was], text));
          const after = worstRatio(colorOf(ink), [now], text);
          if (after < before - 0.02) low.push(`${ink} on ${role}: ${before.toFixed(2)} -> ${after.toFixed(2)}`);
        }
        show(theme, placed(<Box bg={role}>{icon}</Box>));
        const before = Math.min(nonText, worstRatio(tintOf(theme.palette.primary), [was], nonText));
        const after = worstRatio(colorOf('icon'), [now], nonText);
        if (after < before - 0.02) low.push(`icon on ${role}: ${before.toFixed(2)} -> ${after.toFixed(2)}`);
      }
      expect(low).toEqual([]);
    });

    it('draws a solid Button whose label holds and whose fill stands out no less than the page draws it', () => {
      const button = <Button variant="solid" color="primary" {...named('solid')}>a</Button>;
      const low = Object.entries(THEMES).flatMap(([title, options]) => {
        const theme = createUiTheme(options);
        const { text, nonText } = theme.contrast;
        const under = inkOn(tintOf(theme.palette.primary), theme.palette.background.default);
        const fillIn = (children: React.ReactNode): string => {
          show(theme, children);
          return getComputedStyle(screen.getByTestId('solid')).backgroundColor;
        };
        const onPage = worstRatio(fillIn(button), [under], nonText);
        const fill = fillIn(<Box bg="primary">{button}</Box>);
        const onBox = worstRatio(fill, [under], nonText);
        const label = worstRatio(getComputedStyle(screen.getByText('a')).color, [inkOn(fill, under)], text);
        return onBox < onPage || label < text ? [`${title}: fill ${onPage.toFixed(2)} -> ${onBox.toFixed(2)}, label ${label.toFixed(2)}`] : [];
      });
      expect(low).toEqual([]);
    });

    /** A pale brand is calculated for the page, and as typed again on the fill it is typed on. */
    const brand = (
      <Text color="warning" {...named('brand')}>
        a
      </Text>
    );
    const theme = createUiTheme({ palette: { warning: '#FDE68A' } });
    const brandIn = (children: React.ReactNode): string => {
      show(theme, children);
      return colorOf('brand');
    };

    it('reaches through a plain box, a wash and a tint, which paint no paper', () => {
      const onPage = brandIn(brand);
      const onFill = brandIn(<Box bg="primary">{brand}</Box>);
      expect(onFill).not.toBe(onPage);
      for (const inner of [{}, { p: 1 }]) expect(brandIn(<Box bg="primary"><Box {...inner}>{brand}</Box></Box>)).toBe(onFill);
      for (const alone of [{ bg: 'transparent' }, { bg: 'hover' }, { bg: 'selected' }, { tint: { color: 'primary', alpha: 0.1 } }]) {
        expect(brandIn(<Box {...alone}>{brand}</Box>), JSON.stringify(alone)).toBe(onPage);
      }
    });

    it.each([[{ bg: 'hover' }], [{ bg: 'selected' }], [{ tint: { color: 'text', alpha: 0.3 } }]])('counts the wash %j laid over the fill under the words on it', (wash) => {
      for (const mode of ['light', 'dark'] as const) {
        const own = createUiTheme({ mode });
        show(own, <Box bg="primary" {...named('box')}><Box {...wash} {...named('wash')}><Text color="danger" {...named('word')}>a</Text></Box></Box>);
        const painted = (id: string): string => getComputedStyle(screen.getByTestId(id)).backgroundColor;
        const under = inkOn(painted('wash'), painted('box'));
        const reads = (ink: string): number => worstRatio(ink, [under], own.contrast.text);
        expect(reads(colorOf('word')), `${mode} on ${under}`).toBeGreaterThanOrEqual(Math.min(own.contrast.text, Math.max(reads('#ffffff'), reads('#000000'))) - 0.02);
      }
    });

    it('ends at a surface, a Card and a portal', () => {
      const onPage = brandIn(brand);
      const inside: Record<string, React.ReactNode> = {
        paper: <Box bg="paper">{brand}</Box>,
        default: <Box bg="default">{brand}</Box>,
        card: <Card>{brand}</Card>,
        portal: <Portal>{brand}</Portal>,
      };
      for (const [where, children] of Object.entries(inside)) {
        const ink = brandIn(<Box bg="primary">{children}</Box>);
        const held = holdsWordsOnPaper && worstRatio(ink, [theme.palette.background.paper], theme.contrast.text) >= theme.contrast.text;
        expect(held ? onPage : ink, where).toBe(onPage);
      }
    });

    it('keeps what a child holds while the fill comes and goes', () => {
      // An id is new at each mount, so the same one means the child stayed.
      const Held = (): React.JSX.Element => <Text {...named('held')}>{React.useId()}</Text>;
      const tree = (bg?: string): React.JSX.Element => <Provider theme={theme}><Box bg={bg}><Held /></Box></Provider>;
      const { rerender } = render(tree('primary'));
      const first = screen.getByTestId('held').textContent;
      for (const bg of [undefined, 'danger', 'paper', 'primary']) {
        rerender(tree(bg));
        expect(screen.getByTestId('held').textContent, String(bg)).toBe(first);
      }
    });
  });
}
