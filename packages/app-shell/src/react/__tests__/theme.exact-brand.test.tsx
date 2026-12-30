// @vitest-environment jsdom
/**
 * The two halves of a tenant colour under this shell (FUT-8028): the parts that answer for the
 * contrast with their ink paint it as typed, and every word still written in `main` keeps the
 * corrected tone. The second half goes when no component writes a word in `main` any more.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { Avatar } from '@12-apps/ui/data-display/Avatar';
import { Button } from '@12-apps/ui/form/Button';
import { Box } from '@12-apps/ui/layout/Box';
import { ThemeProvider } from '@12-apps/ui/mui/styles';
import { Tabs } from '@12-apps/ui/navigation/Tabs';
import { Text } from '@12-apps/ui/typography/Text';

import { contrastRatio, DEFAULT_SURFACES, MIN_TEXT_CONTRAST, readableInk } from '../../core/brand-palette';
import { createAppTheme } from '../theme';

/** Invented: a pale yellow, a mid blue, a deep green and a lime. */
const SEEDS = ['#f5e663', '#7a9bd1', '#0f3d2e', '#b8ff3c'];
const CASES = (['light', 'dark'] as const).flatMap((mode) => SEEDS.map((hex) => [mode, hex] as const));

const channels = (color: string): number[] => (color.match(/[\d.]+/g) ?? []).map(Number);
const hexOf = (color: string): string => (color.startsWith('#') ? color : `#${channels(color).slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`);
/** What a colour with an alpha shows as over the opaque `under`. */
const seenOn = (color: string, under: string): string => {
  if (color === '#fff') return '#ffffff';
  const [r = 0, g = 0, b = 0, a = 1] = channels(color);
  const below = [1, 3, 5].map((at) => parseInt(under.slice(at, at + 2), 16));
  return hexOf(`rgb(${[r, g, b].map((n, i) => n * a + (below[i] ?? 0) * (1 - a)).join(',')})`);
};

/** The selected pill's own rule: jsdom resolves a cascade by order alone, and MUI's transparent tab is written after it. */
const selectedTab = (): { backgroundColor: string; color: string } => {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((rule): rule is CSSStyleRule => 'selectorText' in rule);
  const pill = rules.filter(({ selectorText }) => selectorText.endsWith('.MuiTab-root.Mui-selected') && screen.getByRole('tab').matches(selectorText));
  const read = (name: string): string => pill.at(-1)?.style.getPropertyValue(name) ?? '';
  return { backgroundColor: read('background-color'), color: read('color') };
};

afterEach(cleanup);

describe('a tenant colour under createAppTheme (FUT-8028)', () => {
  it.each(CASES)('%s %s: the solids paint it as typed, under an ink that reads', (mode, hex) => {
    render(
      <ThemeProvider theme={createAppTheme(mode, { override: { primary: hex } })}>
        <Button color="primary">Save</Button>
        <Box bg="primary" bgStep="solid" dataTestId="box">
          <Text color="primary" ink="onSolid" dataTestId="word">Hello</Text>
        </Box>
        <Avatar color="primary" fallback="AB" dataTestId="avatar" />
        <Tabs variant="pills" color="primary" value="a" items={[{ id: 'a', label: 'One', content: null }]} onChange={() => {}} closeTabLabel="Close" />
      </ThemeProvider>,
    );
    const styleOf = (element: Element) => getComputedStyle(element);
    const button = styleOf(screen.getByRole('button', { name: 'Save' }));
    const tab = selectedTab();
    const avatar = styleOf(screen.getByTestId('avatar'));
    expect([button, tab, avatar, styleOf(screen.getByTestId('box'))].map(({ backgroundColor }) => hexOf(backgroundColor))).toEqual([hex, hex, hex, hex]);
    for (const { color } of [button, tab, avatar, styleOf(screen.getByTestId('word'))]) {
      expect(contrastRatio(seenOn(color, hex), hex)).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    }
  });

  it.each(CASES)('%s %s: `main` stays the corrected tone, for the words still written in it', (mode, hex) => {
    const { primary, secondary } = createAppTheme(mode, { override: { primary: hex, secondary: hex } }).palette;
    for (const { main } of [primary, secondary]) {
      expect(main).toBe(readableInk(hex, DEFAULT_SURFACES[mode], MIN_TEXT_CONTRAST));
      expect(contrastRatio(main, DEFAULT_SURFACES[mode])).toBeGreaterThanOrEqual(MIN_TEXT_CONTRAST);
    }
  });
});
