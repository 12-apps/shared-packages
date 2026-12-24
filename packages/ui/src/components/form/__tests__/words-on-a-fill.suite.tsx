/**
 * WHAT A FILLED PART HOLDS, READ ON THE FILL IT PAINTS (FUT-8028), the same for the web and the native build: a
 * Text, a Heading and a Link inside a Button, a Chip, a Badge, a Toggle and an Avatar, on the page, in a Box a
 * role fills and in a gradient Card. A Heading reads the theme as it is handed down, so it is not read in that Card.
 */
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from '../../../tokens/__tests__/measure';
import { tintOf } from '../../../tokens/declared-role';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../tokens/theme';
import { NavigationProvider } from '../../navigation/Link/navigation-context';

type Any = React.ComponentType<Record<string, unknown>>;

export interface FilledParts {
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
  Box: Any;
  Card: Any;
  Button: Any;
  Chip: Any;
  Badge: Any;
  Toggle: Any;
  Avatar: Any;
  Text: Any;
  Heading: Any;
  Link: Any;
}

const binding: React.ComponentProps<typeof NavigationProvider>['binding'] = { useHref: (to) => to, useLocation: () => ({ pathname: '/', search: '', hash: '' }), useNavigate: () => () => undefined, useParams: () => ({}) };
const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['a green brand, light', { palette: { primary: '#0E9F6E' } }],
  ['a green brand, dark', { mode: 'dark', palette: { primary: '#0E9F6E' } }],
];
const SURFACES = ['page', 'primary Box', 'gradient Card'] as const;
const ROLES = ['primary', 'success', 'warning', 'danger'] as const;

const inkOf = (node: Element): string => {
  const { color } = getComputedStyle(node);
  return color === 'inherit' && node.parentElement ? inkOf(node.parentElement) : color;
};
/** The colours of the nearest paint under `node`: one fill, or every stop of a gradient. */
const paintUnder = (node: Element | null): string[] => {
  if (!node) return [];
  const { backgroundColor, backgroundImage, background } = getComputedStyle(node);
  const stops = `${backgroundImage} ${background}`.includes('gradient') ? (`${backgroundImage || background}`.match(/#[0-9a-f]{6}\b|rgba?\([^)]*\)/gi) ?? []) : [];
  if (stops.length > 0) return stops;
  const clear = ['', 'transparent', 'rgba(0, 0, 0, 0)'].includes(backgroundColor);
  return clear ? paintUnder(node.parentElement) : [backgroundColor];
};

export function describeWordsOnAFill(name: string, parts: FilledParts): void {
  const { Provider, Box, Card, Button, Chip, Badge, Toggle, Avatar, Text, Heading, Link } = parts;

  const FILLED: [string, (role: string, held: React.ReactElement) => React.ReactElement][] = [
    ['a solid Button', (color, held) => <Button color={color}>{held}</Button>],
    ["a solid Button's icon", (color, held) => <Button color={color} icon={held}>Salvar</Button>],
    ['a gradient Button', (color, held) => <Button color={color} variant="gradient">{held}</Button>],
    ["a filled Chip's icon", (color, held) => <Chip color={color} label="rótulo" icon={held} />],
    ['a Badge', (color, held) => <Badge color={color} content={held} />],
    ['a gradient Badge', (color, held) => <Badge color={color} variant="gradient" content={held} />],
    ['a chosen Toggle', (color, held) => <Toggle value="a" selected color={color}>{held}</Toggle>],
    ['an Avatar', (color, held) => <Avatar color={color} icon={held} />],
  ];
  const HELD: Record<string, (word: string) => React.ReactElement> = {
    Text: (word) => <Text>{word}</Text>,
    'muted Text': (word) => <Text color="secondary">{word}</Text>,
    Heading: (word) => <Heading level={4}>{word}</Heading>,
    Link: (word) => <Link to="/a">{word}</Link>,
  };
  const PAIRS = ROLES.flatMap((role) => Object.keys(HELD).map((held) => ({ role, held, word: `${role} ${held}` })));

  describe(`what a filled part holds (${name})`, () => {
    afterEach(cleanup);

    describe.each(THEMES)('%s', (_theme, options) => {
      const ui = createUiTheme(options);
      const { text } = ui.contrast;
      const inks: Record<string, string> = { Text: ui.palette.text.primary, 'muted Text': ui.palette.text.secondary, Heading: ui.palette.text.primary, Link: tintOf(ui.palette.primary) };

      it.each(SURFACES.flatMap((surface) => FILLED.map(([part, draw]) => [part, surface, draw] as const)))('reads on the fill of %s, %s', (part, surface, draw) => {
        const pairs = PAIRS.filter(({ held }) => surface !== 'gradient Card' || held !== 'Heading');
        const drawn = pairs.map(({ role, held, word }) => <React.Fragment key={word}>{draw(role, HELD[held]!(word))}</React.Fragment>);
        const placed = { page: drawn, 'primary Box': <Box bg="primary">{drawn}</Box>, 'gradient Card': <Card variant="gradient" interactive>{drawn}</Card> }[surface];
        render(<NavigationProvider binding={binding}><Provider theme={ui}>{placed}</Provider></NavigationProvider>);
        const low = pairs.flatMap(({ role, held, word }) => {
          const node = screen.getByText(word);
          const paint = paintUnder(node);
          expect(paint.length).toBeGreaterThan(0);
          const seen = (ink: string): number => Math.min(...paint.map((fill) => exactSeen(ink, fill)));
          // As typed: the page's ink on the role's own fill, which no part may read lower than; on a gradient the ink as it stands.
          const ink = inks[held]!;
          const typed = Math.min(exactSeen(ink, tintOf(ui.palette[role])), part.startsWith('a gradient') ? seen(ink) : Infinity);
          const best = Math.max(seen('#fff'), seen('#000'));
          const now = seen(inkOf(node));
          return now >= Math.min(text, typed, best) - 0.02 ? [] : [`${word} ${now.toFixed(2)} (typed ${typed.toFixed(2)})`];
        });
        expect(low.join('; ')).toBe('');
      });
    });
  });
}
