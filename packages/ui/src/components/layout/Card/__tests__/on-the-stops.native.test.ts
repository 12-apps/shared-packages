import { describe, expect, it } from 'vitest';

import { themeOnGrounds } from '../../../../provider/PageTheme.native';
import { onGrounds } from '../../../../tokens/palette-role';
import { alpha } from '../../../../tokens/color';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { inkOn, pageGrounds } from '../../../../tokens/hold-contrast';
import { heldStops } from '../../../../tokens/pair';
import { createUiTheme, type UiThemeOptions } from '../../../../tokens/theme';
import { gradientSurface } from '../../../data-display/Alert/Alert.metrics';
import { badgeBoxStyle } from '../../../data-display/Badge/Badge.look.native';
import { chipPaint } from '../../../data-display/Chip/Chip.look.native';
import { errorTextInk } from '../../../form/Form/Form.ink.native';
import { barLook } from '../../../form/Menubar/Menubar.look.native';
import { checkedPaint } from '../../../form/Switch/Switch.look.native';
import { togglePaint } from '../../../form/Toggle/Toggle.look.native';
import { countLook, tabsPaint, type TabsPaintArgs } from '../../../navigation/Tabs/Tabs.paint.native';
import { cardGradient } from '../Card.gradient';

/** What reads the theme's own text inks inside a gradient Card, and what paints a paper of its own there (FUT-8028). */
const THEMES: Record<string, UiThemeOptions> = {
  light: {},
  dark: { mode: 'dark' },
  'light at 7': { contrast: { text: 7 } },
  'dark at 7': { mode: 'dark', contrast: { text: 7 } },
  'text 3, nonText 1': { contrast: { text: 3, nonText: 1 } },
  'a see-through brand': { palette: { primary: 'rgba(21, 101, 192, 0.4)' } },
  'a see-through brand, dark': { mode: 'dark', palette: { primary: 'rgba(21, 101, 192, 0.4)' } },
  'a pale brand': { palette: { primary: '#A7F3D0' } },
  'a green brand': { palette: { primary: '#00A859' } },
};
const near = 0.001;
const laid = (fill: string, ground: string): string => (fill === 'transparent' ? ground : inkOn(fill, ground));
const idle = { selected: false, disabled: false, pressed: false };
const open = { ...idle, selected: true };

describe.each(Object.entries(THEMES))('on a gradient Card, %s', (_name, options) => {
  const page = createUiTheme(options);
  const { grounds, typed } = cardGradient(page, [page.palette.primary], true);
  const theme = onGrounds(themeOnGrounds(page, grounds, typed));
  const { text, nonText } = page.contrast;
  const reads = (ink: string, fill: string, least = text): void => {
    for (const ground of grounds) expect(exactSeen(ink, laid(fill, ground)), `${ink} on ${fill} on ${ground}`).toBeGreaterThanOrEqual(least - near);
  };
  const tabs = (variant: TabsPaintArgs['variant']) =>
    tabsPaint(theme, { variant, size: 'md', density: 'normal', color: 'primary', orientation: 'horizontal', scrollable: false, centered: false, viewportWidth: undefined });

  it('holds the text inks on the stops and under the theme\'s own washes', () => {
    const { text: inks, action } = theme.palette;
    for (const wash of ['transparent', action.hover, action.selected]) for (const ink of [inks.primary, inks.secondary]) reads(ink, wash);
    reads(action.active, 'transparent', nonText);
  });

  it('a wash and a disabled text show on each stop as well as the typed ones did on it as typed', () => {
    const { text: inks, action } = theme.palette;
    const pairs = [[inks.disabled, page.palette.text.disabled], [action.hover, page.palette.action.hover], [action.selected, page.palette.action.selected]] as const;
    for (const [now, then] of pairs) for (const [i, ground] of grounds.entries()) {
      expect(exactSeen(laid(now, ground), ground), `${now} for ${then} on ${ground}`).toBeGreaterThanOrEqual(exactSeen(laid(then, typed[i] ?? ''), typed[i] ?? '') - 0.02);
    }
  });

  it('the disabled ink it hands down, a text\'s and an action\'s, shows as well as the typed one did', () => {
    const { text: inks, action } = themeOnGrounds(page, grounds, typed).palette;
    const pairs = [[inks.disabled, page.palette.text.disabled], [action.disabled, page.palette.action.disabled]] as const;
    for (const [now, then] of pairs) for (const [i, ground] of grounds.entries()) {
      expect(exactSeen(laid(now, ground), ground), `${now} for ${then} on ${ground}`).toBeGreaterThanOrEqual(exactSeen(laid(then, typed[i] ?? ''), typed[i] ?? '') - 0.02);
    }
  });

  it('a pressed neutral chip shows on each stop as well as the typed wash did', () => {
    const typedWash = alpha(page.palette.action.selected, 0.12);
    const wash = String(chipPaint(theme, 'filled', 'neutral', false).pressed.backgroundColor);
    for (const [i, ground] of grounds.entries()) {
      expect(exactSeen(laid(wash, ground), ground), `${wash} on ${ground}`).toBeGreaterThanOrEqual(
        // A pale stop takes the wash whole, and there is no more of it to lay.
        Math.min(exactSeen(laid(typedWash, typed[i] ?? ''), typed[i] ?? '') - 0.02, exactSeen(alpha(wash, 1), ground)),
      );
    }
    reads(theme.palette.text.primary, wash);
  });

  it('the ring of a Badge and the lines of an enclosed strip stand on the stops', () => {
    reads(String(badgeBoxStyle(theme, { variant: 'default', color: 'primary', size: 'md' } as Parameters<typeof badgeBoxStyle>[1]).borderColor), 'transparent', nonText);
    for (const state of [idle, open]) reads(String(tabs('enclosed').tab(state).borderColor), 'transparent', nonText);
    reads(String(tabs('enclosed').list.borderBottomColor), 'transparent', nonText);
  });

  it('so an idle tab, toggle and unaccented chip read with nothing of their own', () => {
    for (const variant of ['default', 'pills', 'underline'] as const) reads(String(tabs(variant).label(idle).color), 'transparent');
    for (const variant of ['default', 'underline'] as const) reads(String(tabs(variant).label(open).color), 'transparent');
    for (const variant of ['default', 'outline', 'soft'] as const) for (const color of ['neutral', 'primary'] as const) {
      const { frame, ink } = togglePaint(theme, { variant, color, selected: false, disabled: false });
      reads(ink, String(frame.backgroundColor));
      if (variant !== 'soft') reads(String(frame.borderColor), 'transparent', nonText);
    }
    for (const color of ['neutral', 'primary', 'success', 'danger'] as const) {
      const { container, pressed, label } = chipPaint(theme, 'soft', color, false);
      for (const fill of [container, pressed]) reads(String(label.color), String(fill.backgroundColor));
    }
    const chip = chipPaint(theme, 'outlined', 'neutral', false);
    reads(String(chip.label.color), String(chip.container.backgroundColor ?? 'transparent'));
    reads(String(chip.container.borderColor), 'transparent', nonText);
  });

  it('a bar, a checked switch and a form\'s error, handed the Card\'s theme as it is, stand on every stop', () => {
    const handed = themeOnGrounds(page, grounds, typed);
    const bare = { ariaLabel: 'm', items: [] };
    reads(barLook(handed, { ...bare, transparent: true }).ink, 'transparent');
    reads(errorTextInk(handed), 'transparent');
    const { bar, ink } = barLook(handed, { ...bare, color: 'primary' });
    const track = checkedPaint(handed, {} as Parameters<typeof checkedPaint>[1], page.palette.primary);
    for (const [on, fill] of [[ink, String(bar.backgroundColor)], [track.ink, track.fills[0] ?? '']] as const) {
      reads(on, fill);
      reads(fill, 'transparent', nonText);
    }
    expect(barLook(handed, bare)).toMatchObject({ bar: { backgroundColor: page.palette.background.paper }, ink: page.palette.text.primary });
  });

  it('a gradient Alert reads, and stands on every stop or as far off them as its ink lets it', () => {
    const hue = page.palette.info;
    const { backgroundColor, color: ink } = gradientSurface(hue, themeOnGrounds(page, grounds, typed));
    const fills = [backgroundColor as string];
    for (const fill of fills) for (const ground of grounds) {
      const under = inkOn(fill, ground);
      expect(exactSeen(ink, under), `${ink} on ${under}`).toBeGreaterThanOrEqual(text - near);
    }
    // Under dark ink on a pale stop no fill does both: white is then the furthest there is.
    const worst = (all: readonly string[]): number => Math.min(...all.flatMap((fill) => grounds.map((ground) => exactSeen(inkOn(fill, ground), ground))));
    const furthest = worst([alpha(page.mode === 'dark' ? '#000' : '#fff', 0.9)]);
    expect(worst(fills), fills.join(' ')).toBeGreaterThanOrEqual(Math.min(nonText, furthest) - 0.02);
  });

  it('and the open enclosed tab and the count pill are read on the page\'s paper', () => {
    const { paper } = page.palette.background;
    const tab = tabs('enclosed');
    expect([tab.tab(open).backgroundColor, tab.label(open).color]).toEqual([paper, page.palette.primary.main]);
    for (const tone of ['neutral', 'warning'] as const) expect(countLook(theme, tone)).toEqual(countLook(page, tone));
  });
});

it('a stop that already holds is painted as typed, under the ink that leaves it alone', () => {
  const { ink, fills } = heldStops(['#4caf50', '#a5d6a7'], '#fff', [], { text: 4.5, nonText: 3 });
  expect([ink, fills]).toEqual(['rgba(0, 0, 0, 0.87)', ['#4caf50', '#a5d6a7']]);
});

it.each(['light', 'dark'] as const)('a see-through brand\'s checked switch stands on the page too, %s', (mode) => {
  const page = createUiTheme({ mode, palette: { primary: 'rgba(21, 101, 192, 0.4)' } });
  for (const fill of checkedPaint(page, {} as Parameters<typeof checkedPaint>[1], page.palette.primary).fills) {
    for (const ground of pageGrounds(page)) expect(exactSeen(fill, ground), `${fill} on ${ground}`).toBeGreaterThanOrEqual(3);
  }
});
