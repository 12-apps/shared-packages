/**
 * WHAT HAS NO FILL OF ITS OWN READS ON THE FILL BEHIND IT (FUT-8028), the same for the web and the
 * native build: a quiet Button, a soft Chip and a Toggle on a Box a role fills hold their label there,
 * at rest, and a Button's line with it. Held for the page they read down to 1.03 on such a fill.
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { inkOn, worstRatio } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../../tokens/theme';

type Any = React.ComponentType<Record<string, unknown>>;

export interface QuietParts {
  /** The prop a part takes its test id by. */
  id: string;
  Box: Any;
  Button: Any;
  Chip: Any;
  Toggle: Any;
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
}

const THEMES: Record<string, UiThemeOptions> = {
  light: {},
  dark: { mode: 'dark' },
  'light at 7': { contrast: { text: 7 } },
  'a pale brand': { palette: { primary: '#93C5FD' } },
  'a navy brand, dark': { mode: 'dark', palette: { primary: '#1E3A8A' } },
};
const GROUNDS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'inverse'] as const;
/** Not `neutral`: it writes in the text inks the Box hands down, which `role-fill.suite` reads. */
const COLOURS = ['primary', 'success', 'danger'] as const;

/** The better of white and black, or the ratio asked: at 7 a middle tone leaves neither the number. */
const reachable = (ground: string, asked: number): number => Math.min(asked, Math.max(...['#ffffff', '#000000'].map((ink) => worstRatio(ink, [ground], asked))));

export function describeQuietOnFill(name: string, { id, Box, Button, Chip, Toggle, Provider }: QuietParts): void {
  const named = { [id]: 'part' };
  const pairs = GROUNDS.flatMap((bg) => COLOURS.map((color) => ({ bg, color, box: `${color} on ${bg}` })));
  const parts: Record<string, (color: string) => React.ReactElement> = {
    ...Object.fromEntries(['outline', 'ghost', 'text', 'glass'].map((variant) => [`${variant} Button`, (color: string) => <Button variant={variant} color={color} {...named}>a</Button>])),
    'soft Chip': (color) => <Chip variant="soft" color={color} label="a" {...named} />,
    'soft Toggle': (color) => <Toggle variant="soft" color={color} value="a" {...named}>a</Toggle>,
    'outline Toggle': (color) => <Toggle variant="outline" color={color} value="a" {...named}>a</Toggle>,
  };
  /** The part's label, fill and line on the Box behind it, as they show. */
  const seen = (behind: string): { label: string; ground: string; line: string; fill: string } => {
    const node = screen.getByTestId(behind);
    const [part, box] = [within(node).getByTestId('part'), node].map((each) => getComputedStyle(each));
    const ground = inkOn(box?.backgroundColor ?? '', '#ffffff');
    const fill = part?.backgroundColor;
    return { label: getComputedStyle(within(node).getByText('a')).color, ground, line: part?.borderTopColor ?? '', fill: fill ? inkOn(fill, ground) : ground };
  };

  describe(`what paints no fill, on a Box a role fills (${name})`, () => {
    afterEach(cleanup);
    const cases = Object.entries(THEMES).flatMap(([title, options]) => Object.keys(parts).map((part) => [part, title, options] as const));

    it.each(cases)('%s, %s: the label and the line hold on every fill', (part, _title, options) => {
      const theme = createUiTheme(options);
      const { text, nonText } = theme.contrast;
      const low: string[] = [];
      // Every pair in ONE mount, each on its own Box: a mount per pair held the worker for more than a minute.
      render(<Provider theme={theme}>{pairs.map(({ bg, color, box }) => <Box key={box} bg={bg} {...{ [id]: box }}>{parts[part]?.(color)}</Box>)}</Provider>);
      for (const { box } of pairs) {
        const { label, ground, line, fill } = seen(box);
        const reads = worstRatio(label, [fill], text);
        if (reads < reachable(fill, text) - 0.02) low.push(`${box}: label ${reads.toFixed(2)}`);
        const edge = worstRatio(line, [ground], nonText);
        if (part === 'outline Button' && edge < nonText - 0.02) low.push(`${box}: line ${edge.toFixed(2)}`);
      }
      expect(low.join('; ')).toBe('');
    });
  });
}
