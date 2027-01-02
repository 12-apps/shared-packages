/**
 * A COLOUR A SCREEN WRITES ROUND THE STRIP STILL PAINTS ITS TABS (FUT-8234).
 *
 * `Tabs` takes no `sx`, so a screen writes `.MuiTab-root` rules on a part round it. Those rules stand before the library's in the page,
 * so the library's may weigh no more than MUI's own did. jsdom weighs no selector: `pageIn` does, `:where()` as nothing.
 */
import Box from '@mui/material/Box/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import type * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { SETTINGS } from '../../../../test-utils/__tests__/contrast-grid';
import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { pageIn, readingsUnder, type State } from '../../../../test-utils/__tests__/painted-words';
import { isTranslucent } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { Box as FilledBox } from '../../../layout/Box/Box';
import { Card } from '../../../layout/Card/Card';
import { Tabs } from '../Tabs';
import type { TabItem, TabsVariant } from '../Tabs.base';

const IDLE = 'rgb(1, 2, 3)';
const PICKED = 'rgb(4, 5, 6)';
const VARIANTS = ['default', 'pills', 'underline', 'enclosed'] as const;
const STATES: [string, State[]][] = [
  ['at rest', []],
  ['under a pointer', ['hover']],
  ['under a press', ['hover', 'active', 'held']],
  ['under a finger', ['active', 'held']],
  ['under the focus', ['focus-visible']],
];
const ITEMS: TabItem[] = [
  { id: 'a', label: 'Picked', content: '', badge: 3, closable: true, count: { value: 2 } },
  { id: 'b', label: 'Idle', content: '', badge: 3, closable: true, count: { value: 2 } },
];

/** The strip in a part that writes `rules` for what is in it. */
const drawn = (variant: TabsVariant, rules: Record<string, object>): { idle: HTMLElement; picked: HTMLElement } => {
  render(
    webShell.wrap(
      createUiTheme(),
      <Box sx={rules}>
        <Tabs closeTabLabel="Close" items={ITEMS} value="a" variant={variant} onChange={() => undefined} onTabClose={() => undefined} />
      </Box>,
    ),
  );
  return { idle: screen.getByRole('tab', { selected: false }), picked: screen.getByRole('tab', { selected: true }) };
};

afterEach(cleanup);

describe.each(VARIANTS)('the labels of a %s strip', (variant) => {
  it.each(STATES)('are in the colours the screen writes, %s', (_, states) => {
    const { idle, picked } = drawn(variant, { '& .MuiTab-root.MuiTab-root': { color: IDLE }, '& .MuiTab-root.MuiTab-root.Mui-selected': { color: PICKED } });
    const painted = pageIn(states);
    expect([painted.stated(idle, 'color'), painted.stated(picked, 'color')]).toEqual([IDLE, PICKED]);
  });

  it('take a colour written with the least weight that beat MUI at rest', () => {
    // The strip itself states the chosen label of these two, over MUI's own rule.
    const chosen = variant === 'pills' || variant === 'underline' ? '.MuiTab-root.MuiTab-root.Mui-selected' : '.MuiTab-root.Mui-selected';
    const { idle, picked } = drawn(variant, { '& .MuiTab-root': { color: IDLE }, [`& ${chosen}`]: { color: PICKED } });
    expect([idle, picked].map((tab) => pageIn().stated(tab, 'color'))).toEqual([IDLE, PICKED]);
  });

  it.each(STATES)('take a colour written for one class, %s, but for the hover of an underlined one', (_, states) => {
    const { idle } = drawn(variant, { '& .MuiTab-root': { color: IDLE } });
    // That hover changed the colour before, so it still does over a rule for the tab at rest.
    const kept = variant !== 'underline' || !states.includes('hover');
    expect(pageIn(states).stated(idle, 'color') === IDLE).toBe(kept);
  });

  it('keep the ground the screen writes, under a press too', () => {
    const { idle } = drawn(variant, { '& .MuiTab-root.MuiTab-root:hover': { backgroundColor: IDLE } });
    expect(pageIn(['hover', 'active', 'held']).stated(idle, 'background-color', 'background')).toBe(IDLE);
  });

  it('wear the focus ring the screen writes', () => {
    const { idle } = drawn(variant, { '& .MuiTab-root:focus-visible': { outline: `3px solid ${IDLE}` } });
    expect(pageIn(['focus-visible']).stated(idle, 'outline')).toBe(`3px solid ${IDLE}`);
  });

  it('keep the colours the screen writes for what is in them', () => {
    const { idle } = drawn(variant, {
      '& [role="button"]': { color: IDLE, outlineColor: IDLE },
      '& [role="button"]:hover': { color: PICKED, backgroundColor: PICKED },
      '& [data-tone]': { color: IDLE },
      '& .MuiBadge-badge': { backgroundColor: IDLE, color: PICKED },
    });
    const look = (selector: string, property: string, states: State[] = []): string | undefined =>
      pageIn(states).stated(idle.querySelector(selector) as Element, property);
    expect([look('[role="button"]', 'color'), look('[role="button"]', 'outline-color', ['focus-visible'])]).toEqual([IDLE, IDLE]);
    expect([look('[role="button"]', 'color', ['hover']), look('[role="button"]', 'background-color', ['hover'])]).toEqual([PICKED, PICKED]);
    expect([look('[data-tone]', 'color'), look('[data-tone]', 'color', ['hover'])]).toEqual([IDLE, IDLE]);
    expect([look('.MuiBadge-badge', 'background-color'), look('.MuiBadge-badge', 'color')]).toEqual([IDLE, PICKED]);
  });
});

/** A screen's paper in each mode, and the word it writes there. */
const PAPERS = { light: { backgroundColor: '#ffffff', color: '#212121' }, dark: { backgroundColor: '#1b1b1b', color: '#ffffff' } };
const FILLS = ['primary', 'danger', 'info', 'neutral'] as const;

/** One tab of a strip on a filled `Box`, every tab of it written on the screen's own paper. */
const onPaper = (mode: 'light' | 'dark', bg: (typeof FILLS)[number], variant: TabsVariant, item: Partial<TabItem>, selected = true): HTMLElement => {
  const items: TabItem[] = [{ id: 'a', label: 'Picked', content: '', ...item }, { id: 'b', label: 'Idle', content: '', ...item }];
  const strip = <Tabs closeTabLabel="Close" items={items} value="a" variant={variant} onChange={() => undefined} onTabClose={() => undefined} />;
  render(webShell.wrap(createUiTheme({ mode }), <FilledBox bg={bg}><Box sx={{ '& .MuiTab-root.MuiTab-root.MuiTab-root': PAPERS[mode] }}>{strip}</Box></FilledBox>));
  return screen.getByRole('tab', { selected });
};

const least = (tab: HTMLElement, mode: 'light' | 'dark', states: State[], mark: boolean): number =>
  Math.min(...readingsUnder(tab, { ground: PAPERS[mode].backgroundColor, ink: PAPERS[mode].color }, pageIn(states)).filter((reading) => reading.mark === mark).map(({ ratio }) => ratio));

/** The press ripple as MUI lays it in `part`, which mounts it only when it is pressed. */
const rippleIn = (part: Element): Element[] => {
  const root = part.appendChild(document.createElement('span'));
  root.className = 'MuiTouchRipple-root';
  const wave = root.appendChild(document.createElement('span'));
  wave.className = 'MuiTouchRipple-ripple';
  return [root, wave];
};

describe('the selected pill a screen paints', () => {
  const picked = { '& .MuiTab-root.MuiTab-root.MuiTab-root.Mui-selected': { backgroundColor: PICKED, color: IDLE } };

  it.each([['a mouse', ['hover', 'active', 'held']], ['a finger', ['active', 'held']]] as [string, State[]][])('is held by %s with a ring in its own word, and nothing under it', (_, states) => {
    const [root, wave] = rippleIn(drawn('pills', picked).picked) as [Element, Element];
    const pressed = pageIn(states);
    expect(pressed.stated(root, 'box-shadow')).toMatch(/^inset 0 0 0 \S+ currentcolor$/iu);
    expect(pressed.stated(wave, 'color')).toBe('transparent');
  });

  it('has its close glyph and the ring of that in its word', () => {
    const close = drawn('pills', picked).picked.querySelector('[role="button"]') as Element;
    expect([[], ['hover'], ['focus-visible']].map((states) => pageIn(states as State[]).inherited(close, 'color'))).toEqual([IDLE, IDLE, IDLE]);
    expect(pageIn(['focus-visible']).stated(close, 'outline-color')).toMatch(/^currentcolor$/iu);
  });
});

describe.each(['light', 'dark'] as const)('a tab a screen writes on its own paper, on a filled Box (%s)', (mode) => {
  describe.each(FILLS)('of %s', (bg) => {
    it.each(['default', 'underline'] as const)('has a selected close glyph that shows (%s)', (variant) => {
      const tab = onPaper(mode, bg, variant, { closable: true });
      for (const states of [[], ['focus-visible']] as State[][]) expect(least(tab, mode, states, true)).toBeGreaterThanOrEqual(3);
    });

    it.each(['default', 'underline'] as const)('has a selected neutral count that reads (%s)', (variant) => {
      const tab = onPaper(mode, bg, variant, { count: { value: 2 } });
      for (const states of [[], ['hover']] as State[][]) expect(least(tab, mode, states, false)).toBeGreaterThanOrEqual(4.5);
    });

    it.each(VARIANTS)('has an idle count that warns and reads (%s)', (variant) => {
      const tab = onPaper(mode, bg, variant, { count: { value: 2, tone: 'warning' } }, false);
      for (const states of [[], ['hover']] as State[][]) expect(least(tab, mode, states, false)).toBeGreaterThanOrEqual(4.5);
    });
  });
});

it.each(VARIANTS)('a count that warns paints one solid colour, so no ground of a screen shows through it (%s)', (variant) => {
  render(webShell.wrap(createUiTheme(), <Tabs closeTabLabel="Close" items={[{ id: 'a', label: 'A', content: '' }, { id: 'b', label: 'B', content: '', count: { value: 2, tone: 'warning' } }]} value="a" variant={variant} onChange={() => undefined} />));
  const count = screen.getByRole('tab', { selected: false }).querySelector('[data-tone]') as Element;
  expect(isTranslucent(pageIn().stated(count, 'background-color') ?? 'transparent')).toBe(false);
});

/** The ink the page writes for `part` while a pointer is on its tab and not on it: a pointer a test names is on both. */
const inkUnderTab = (part: Element): string | undefined => {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((rule): rule is CSSStyleRule => 'selectorText' in rule);
  return rules.find(({ selectorText }) => /MuiTab-root:hover/u.test(selectorText) && part.matches(selectorText.replaceAll(':hover', '')))?.style.color;
};

describe('with no colour of a screen, a tab', () => {
  interface Case {
    setting?: string;
    around?: React.ComponentProps<typeof FilledBox>;
    variant: TabsVariant;
    color?: 'primary' | 'secondary';
    selected?: boolean;
  }

  /** The neutral count and the close glyph of one tab, at the `setting` of the theme and in the `Box` named. */
  const parts = ({ setting = 'light at 4.5, own brand', around, variant, color, selected = false }: Case) => {
    const theme = SETTINGS.find(({ name }) => name === setting)?.theme ?? createUiTheme();
    const items: TabItem[] = ['a', 'b'].map((id) => ({ id, label: id, content: '', closable: true, count: { value: 2 } }));
    const strip = <Tabs closeTabLabel="Close" items={items} value="a" variant={variant} color={color} onChange={() => undefined} onTabClose={() => undefined} />;
    render(webShell.wrap(theme, around ? <FilledBox {...around}>{strip}</FilledBox> : strip));
    const tab = screen.getByRole('tab', { selected });
    const count = tab.querySelector('[data-tone]') as Element;
    const close = tab.querySelector('[role="button"]') as Element;
    const ink = (part: Element, states: State[] = []): string | undefined => pageIn(states).stated(part, 'color');
    return {
      theme,
      count: { part: count, ground: pageIn().stated(count, 'background-color') as string, ink: ink(count), hot: ink(count, ['hover']) },
      close: { ink: ink(close), underTab: inkUnderTab(close) },
    };
  };
  const TINT = { tint: { color: 'danger', alpha: 0.3 } } as const;

  it('has its neutral count on the wash and in the grey of the theme, on the page', () => {
    const { theme, count } = parts({ variant: 'default', selected: true });
    expect(count).toMatchObject({ ground: theme.palette.action.selected, ink: theme.palette.text.secondary, hot: theme.palette.text.secondary });
    expect(count.part.hasAttribute('picked')).toBe(false);
  });

  it('has its neutral count in its word, on a fill where that reads on the wash, and the grey does not', () => {
    const { theme, count } = parts({ variant: 'enclosed', around: { bg: 'primary' } });
    expect(count).toMatchObject({ ground: theme.palette.action.selected, ink: 'currentColor', hot: 'currentColor' });
  });

  it('has the word of its own colour asked for that, and not of the first', () => {
    const { count } = parts({ setting: 'dark at 7, pale brand solved', variant: 'default', color: 'secondary', selected: true, around: { bg: 'neutral' } });
    expect(count).toMatchObject({ ink: 'currentColor', hot: 'currentColor' });
  });

  it('has its close glyph in its word, on a fill where the grey is lost', () => {
    expect(parts({ variant: 'default', around: { bg: 'primary' } }).close).toMatchObject({ ink: 'currentColor', underTab: 'currentColor' });
  });

  it('has its close glyph in a shade of the grey off a fill', () => {
    const { theme, close } = parts({ setting: 'light at 4.5, pale brand solved', variant: 'enclosed', around: TINT });
    expect(close.underTab).toMatch(/^rgb/u);
    expect(close.underTab).not.toBe(theme.palette.action.active);
  });

  it('has its close glyph in the grey, on its own paper on a fill', () => {
    const { theme, close } = parts({ variant: 'enclosed', selected: true, around: { bg: 'primary' } });
    expect(close).toMatchObject({ ink: theme.palette.action.active, underTab: theme.palette.action.active });
  });

  it('has a count of one solid colour where its word reads at rest and not under a pointer', () => {
    const { count } = parts({ setting: 'light at 7, own brand', variant: 'pills', around: { bg: 'info' } });
    expect([isTranslucent(count.ground), count.ink === 'currentColor']).toEqual([false, false]);
  });

  it('has the grey on the count of a selected pill, whose ground is solid', () => {
    const { count } = parts({ setting: 'light at 7, own brand', variant: 'pills', selected: true, around: { bg: 'primary' } });
    expect([isTranslucent(count.ground), count.ink === 'currentColor']).toEqual([false, false]);
  });

  it('has one ink on the count of a plain one, which a pointer lays nothing under', () => {
    const { count } = parts({ variant: 'default', around: TINT });
    expect(count.hot).toBe(count.ink);
  });

  it('has its count on one colour over the two of a glass card on a fill', () => {
    const strip = <Tabs closeTabLabel="Close" items={[{ id: 'a', label: 'A', content: '' }, { id: 'b', label: 'B', content: '', count: { value: 2, tone: 'warning' } }]} value="a" onChange={() => undefined} />;
    render(webShell.wrap(createUiTheme(), <FilledBox bg="danger"><Card variant="glass">{strip}</Card></FilledBox>));
    const count = screen.getByRole('tab', { selected: false }).querySelector('[data-tone]') as Element;
    expect(pageIn().stated(count, 'background-color')).toMatch(/^rgba?\([^()]*\)$/u);
  });
});
