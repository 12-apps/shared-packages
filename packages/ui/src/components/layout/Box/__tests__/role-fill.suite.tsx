/**
 * WHAT READS ON A BOX A ROLE FILLS (FUT-8028), the same for the web and the native build:
 * `Text` and `AnimatedIcon` hold their ratio on the fill or read no lower than they did on
 * the fill as typed; nothing else in there moves, and a paper inside is the page again.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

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
const INKS = ['neutral', 'secondary', 'primary', 'success', 'warning', 'info', 'danger'] as const;

const colorOf = (id: string): string => getComputedStyle(screen.getByTestId(id)).color;

/** The ink of each reading as the theme was given it. */
const typedInks = (theme: UiTheme): Record<string, string> => ({
  ...Object.fromEntries(INKS.map((ink) => [ink, declaredPair(theme.palette[ink]).main])),
  neutral: theme.palette.text.primary,
  secondary: theme.palette.text.secondary,
});

export function describeRoleFill(name: string, { id, Box, Text, AnimatedIcon, Button, Card, Portal, glyph, Provider }: RoleFillParts): void {
  const named = (value: string): Record<string, string> => ({ [id]: value });
  const show = (theme: UiTheme, children: React.ReactNode): void => {
    cleanup();
    render(<Provider theme={theme}>{children}</Provider>);
  };
  const texts = INKS.map((ink) => (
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
        show(theme, placed(<Box bg={role} {...named('box')}>{texts}</Box>));
        const now = inkOn(getComputedStyle(screen.getByTestId('box')).backgroundColor, page);
        const was = inkOn(tintOf(theme.palette[role]), page);
        for (const ink of INKS) {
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

    it('leaves an ink that holds on the fill as the page draws it', () => {
      const theme = createUiTheme();
      show(theme, texts);
      const onPage = Object.fromEntries(INKS.map((ink) => [ink, colorOf(ink)]));
      for (const role of ROLES) {
        const fill = theme.palette[role].main;
        show(theme, <Box bg={role}>{texts}</Box>);
        for (const ink of INKS) {
          if (worstRatio(onPage[ink] as string, [fill], 4.5) >= 4.5) expect(colorOf(ink), `${ink} on ${role}`).toBe(onPage[ink]);
        }
      }
    });

    it('moves no Button in it', () => {
      for (const options of Object.values(THEMES)) {
        const theme = createUiTheme(options);
        const look = (): string[] => ['solid', 'outline', 'ghost'].map((variant) => {
          const { color, backgroundColor, borderColor } = getComputedStyle(screen.getByTestId(variant));
          return [color, backgroundColor, borderColor].join(' | ');
        });
        const buttons = ['solid', 'outline', 'ghost'].map((variant) => (
          <Button key={variant} variant={variant} color="primary" {...named(variant)}>
            a
          </Button>
        ));
        show(theme, buttons);
        const onPage = look();
        show(theme, <Box bg="primary">{buttons}</Box>);
        expect(look()).toEqual(onPage);
      }
    });

    /** The muted ink, which holds on the page and misses on the primary, so it moves there. */
    const muted = (
      <Text color="secondary" {...named('muted')}>
        a
      </Text>
    );
    const theme = createUiTheme();
    const mutedIn = (children: React.ReactNode): string => {
      show(theme, children);
      return colorOf('muted');
    };

    it('reaches through a plain box, a wash and a tint, which paint no paper', () => {
      const onPage = mutedIn(muted);
      const onFill = mutedIn(<Box bg="primary">{muted}</Box>);
      expect(onFill).not.toBe(onPage);
      for (const inner of [{}, { p: 1 }]) expect(mutedIn(<Box bg="primary"><Box {...inner}>{muted}</Box></Box>)).toBe(onFill);
      for (const alone of [{ bg: 'transparent' }, { bg: 'hover' }, { bg: 'selected' }, { tint: { color: 'primary', alpha: 0.1 } }]) {
        expect(mutedIn(<Box {...alone}>{muted}</Box>), JSON.stringify(alone)).toBe(onPage);
      }
    });

    it('ends at a surface, a Card and a portal', () => {
      const onPage = mutedIn(muted);
      const inside: Record<string, React.ReactNode> = {
        paper: <Box bg="paper">{muted}</Box>,
        default: <Box bg="default">{muted}</Box>,
        card: <Card>{muted}</Card>,
        portal: <Portal>{muted}</Portal>,
      };
      for (const [where, children] of Object.entries(inside)) expect(mutedIn(<Box bg="primary">{children}</Box>), where).toBe(onPage);
    });

    it('keeps what a child holds while the fill comes and goes', () => {
      const Held = (): React.JSX.Element => <Text {...named('held')}>{React.useState(() => String(Math.random()))[0]}</Text>;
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
