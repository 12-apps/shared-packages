import { act as act_, fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sectionNavBarInset } from './SectionNav.inset.native';
import { SectionNav } from './SectionNav.native';
import type { SectionNavAction, SectionNavDestination, SectionNavProps } from './SectionNav.types.native';
import { EN_US_SECTION_NAV_COPY } from '../../../en-US.navigation';
import { Icon } from '../../../icons/Icon.native';
import AddGlyph from '../../../icons/glyphs/Add';
import { UiProvider } from '../../../provider/UiProvider.native';
import { blend, decomposeColor, getContrastRatio } from '../../../tokens/color';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../tokens/theme';

/** What the device reported at launch; `null` is a host with no native module. */
const launch = vi.hoisted(() => ({ metrics: null as { insets: { bottom: number } } | null }));
vi.mock('react-native-safe-area-context', async (original) => {
  const real = await original<typeof import('react-native-safe-area-context')>();
  return Object.defineProperty({ ...real }, 'initialWindowMetrics', { get: () => launch.metrics });
});

/** What each drawn `Text` was given: react-native-web drops the props only a device reads. */
const texts = vi.hoisted(() => [] as Array<Record<string, unknown>>);
vi.mock('react-native', async (original) => {
  const real = await original<typeof import('react-native')>();
  const { createElement } = await import('react');
  return {
    ...real,
    Text: (props: Record<string, unknown>) => {
      texts.push(props);
      return createElement(real.Text as React.ElementType, props);
    },
  };
});

/** How far each drawing of `caption` may grow with the reader's text size. */
const capOf = (caption: string) => texts.filter((props) => props.children === caption).map((props) => props.maxFontSizeMultiplier);

const icon = <Icon glyph={AddGlyph} />;
const slot = (id: string, more: Partial<SectionNavDestination> = {}): SectionNavDestination => ({
  id,
  label: `Slot ${id}`,
  icon,
  onSelect: () => undefined,
  ...more,
});
const act = (more: Partial<SectionNavAction> = {}): SectionNavAction => ({
  label: 'Pay all',
  icon,
  onSelect: () => undefined,
  ...more,
});

function show(props: Partial<SectionNavProps> = {}, { bottom = 0, ...theme }: (UiTheme | UiThemeOptions) & { bottom?: number } = {}) {
  return render(
    <UiProvider theme={theme}>
      <SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom, left: 0 }}>
        <SectionNav layout="bar" label="Operations" destinations={[slot('a')]} copy={EN_US_SECTION_NAV_COPY} {...props} />
      </SafeAreaInsetsContext.Provider>
    </UiProvider>,
  );
}
const nav = (): HTMLElement => screen.getByRole('navigation');
const dest = (id: string): HTMLElement => screen.getByTestId(`section-nav-dest-${id}`);
const primary = (): HTMLElement => screen.getByTestId('section-nav-primary');
const styleOf = (element: Element): CSSStyleDeclaration => window.getComputedStyle(element);
const labelOf = (id: string): CSSStyleDeclaration => within(dest(id)).getByText(`Slot ${id}`).style;
const order = (): (string | null)[] => screen.getAllByRole('button').map((button) => button.getAttribute('data-testid'));

afterEach(() => {
  launch.metrics = null;
  texts.length = 0;
});

describe('SectionNav (native)', () => {
  it('is the navigation landmark, named by its label, on the paper with a hairline above', () => {
    show();
    expect(nav().getAttribute('aria-label')).toBe('Operations');
    const surface = styleOf(screen.getByTestId('section-nav-surface'));
    expect(surface.backgroundColor).toBe('rgb(255, 255, 255)');
    expect(surface.borderTopWidth).toBe('1px');
  });

  it('puts the primary in the middle, and the extra slot of an odd count after it', () => {
    show({ destinations: [slot('a'), slot('b'), slot('c'), slot('d')], primary: act() });
    expect(order()).toEqual(
      ['dest-a', 'dest-b', 'primary', 'dest-c', 'dest-d'].map((id) => `section-nav-${id}`),
    );
  });

  it('draws the slots alone with no primary, and no lifted strip', () => {
    show({ destinations: [slot('a'), slot('b')] });
    expect(order()).toEqual(['section-nav-dest-a', 'section-nav-dest-b']);
    expect(styleOf(nav()).height).toBe('60px');
    expect(styleOf(nav()).marginTop).toMatch(/^-?0px$/);
  });

  it('takes test ids from the prefix, and from a slot and a primary that bring their own', () => {
    show({
      dataTestId: 'dock',
      destinations: [slot('a'), slot('b', { dataTestId: 'mine' })],
      primary: act({ dataTestId: 'pay' }),
    });
    expect(screen.getByTestId('dock')).toBe(nav());
    expect(order()).toEqual(['dock-dest-a', 'pay', 'mine']);
  });

  it('runs onSelect on a press of a slot and of the primary', () => {
    const onSelect = vi.fn();
    const onPay = vi.fn();
    show({ destinations: [slot('a', { onSelect })], primary: act({ onSelect: onPay }) });
    fireEvent.click(dest('a'));
    fireEvent.click(primary());
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onPay).toHaveBeenCalledTimes(1);
  });

  it('accepts href and linkComponent and follows neither', () => {
    const Link = vi.fn(() => null);
    show({ destinations: [slot('a', { href: '/a', onSelect: undefined })], linkComponent: Link });
    fireEvent.click(dest('a'));
    expect(Link).not.toHaveBeenCalled();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
    expect(dest('a').hasAttribute('href')).toBe(false);
  });

  describe('the slot that is on', () => {
    it('wears a pill and a bolder label in the body ink, not a colour alone', () => {
      show({ destinations: [slot('on', { active: true }), slot('off', { active: false })] });
      const pill = (id: string) => styleOf(screen.getByTestId(`section-nav-dest-${id}-pill`)).backgroundColor;
      expect(pill('on')).not.toBe(pill('off'));
      expect(Number(labelOf('on').fontWeight)).toBeGreaterThan(Number(labelOf('off').fontWeight));
      expect(labelOf('on').color).not.toBe(labelOf('off').color);
    });

    it('is the current page when it is a place, and a pressed toggle when it is an act', () => {
      show({
        destinations: [
          slot('here', { href: '/here', active: true }),
          slot('there', { href: '/there' }),
          slot('toggled', { active: true }),
          slot('untoggled', { active: false }),
          slot('plain'),
        ],
      });
      const said = (id: string) => [dest(id).getAttribute('aria-current'), dest(id).getAttribute('aria-pressed')];
      expect(said('here')).toEqual(['page', null]);
      expect(said('there')).toEqual([null, null]);
      expect(said('toggled')).toEqual([null, 'true']);
      expect(said('untoggled')).toEqual([null, 'false']);
      expect(said('plain')).toEqual([null, null]);
    });
  });

  describe('a control that is not live', () => {
    it('takes no press while disabled', () => {
      const onSelect = vi.fn();
      show({ destinations: [slot('a', { disabled: true, onSelect })], primary: act({ disabled: true, onSelect }) });
      fireEvent.click(dest('a'));
      fireEvent.click(primary());
      expect(onSelect).not.toHaveBeenCalled();
      expect(dest('a').getAttribute('aria-disabled')).toBe('true');
      expect(primary().getAttribute('aria-disabled')).toBe('true');
    });

    it('is busy while loading: a spinner for its icon, focusable, and it drops the press', () => {
      const onSelect = vi.fn();
      show({ destinations: [slot('a', { loading: true, onSelect })], primary: act({ loading: true, onSelect }) });
      for (const control of [dest('a'), primary()]) {
        expect(control.getAttribute('aria-busy')).toBe('true');
        expect(within(control).getByTestId('section-nav-spinner')).toBeTruthy();
        expect(control.hasAttribute('disabled')).toBe(false);
        fireEvent.click(control);
      }
      expect(onSelect).not.toHaveBeenCalled();
    });

    it('still answers a press while dimmed, so the host can say why', () => {
      const onSelect = vi.fn();
      show({ destinations: [slot('a', { dimmed: true, onSelect })], primary: act({ dimmed: true, onSelect }) });
      fireEvent.click(dest('a'));
      fireEvent.click(primary());
      expect(onSelect).toHaveBeenCalledTimes(2);
    });

    it('is drawn with a lighter label, and is never lit', () => {
      show({ destinations: [slot('live'), slot('dim', { dimmed: true, active: true })] });
      expect(Number(labelOf('dim').fontWeight)).toBeLessThan(Number(labelOf('live').fontWeight));
      expect(dest('dim').hasAttribute('data-lit')).toBe(false);
    });

    it('is drawn with a fainter icon, in a slot and in the raised button', () => {
      const glyph = (id: string) => <Icon glyph={AddGlyph} testID={id} />;
      show({
        destinations: [slot('live', { icon: glyph('live') }), slot('dim', { icon: glyph('dim'), dimmed: true })],
        primary: act({ icon: glyph('act'), dimmed: true }),
      });
      const strength = (id: string) => styleOf(screen.getByTestId(id).parentElement as HTMLElement).opacity;
      expect(['live', 'dim', 'act'].map(strength)).toEqual(['1', '0.6', '0.6']);
    });

    it('loses the primary its fill', () => {
      const { unmount } = show({ primary: act() });
      const live = styleOf(screen.getByTestId('section-nav-primary-disc')).backgroundColor;
      unmount();
      show({ primary: act({ dimmed: true }) });
      expect(styleOf(screen.getByTestId('section-nav-primary-disc')).backgroundColor).not.toBe(live);
    });
  });

  describe('its counts', () => {
    it('caps both at 99+ and says the whole number in the slot’s name', () => {
      show({ destinations: [slot('a', { badge: 120, quietBadge: 100 })] });
      expect(within(dest('a')).getAllByText('99+')).toHaveLength(2);
      const { badge, quietBadge } = EN_US_SECTION_NAV_COPY;
      expect(dest('a').getAttribute('aria-label')).toBe(`Slot a, ${badge(120)}, ${quietBadge?.(100)}`);
    });

    it('draws 99 whole', () => {
      show({ destinations: [slot('a', { badge: 99, quietBadge: 98 })] });
      expect(within(dest('a')).getByText('99')).toBeTruthy();
      expect(within(dest('a')).getByText('98')).toBeTruthy();
    });

    it('draws nothing for 0, and leaves the name alone', () => {
      show({ destinations: [slot('a', { badge: 0, quietBadge: 0 })] });
      expect(within(dest('a')).queryAllByText('0')).toHaveLength(0);
      expect(dest('a').getAttribute('aria-label')).toBe('Slot a');
    });

    it('says "!" in the words for attention, or for one when the host has none', () => {
      const { unmount } = show({ destinations: [slot('a', { badge: '!' })] });
      expect(within(dest('a')).getByText('!')).toBeTruthy();
      expect(dest('a').getAttribute('aria-label')).toBe(`Slot a, ${EN_US_SECTION_NAV_COPY.attention}`);
      unmount();
      show({ destinations: [slot('a', { badge: '!' })], copy: { close: 'Close', badge: (n) => `${n} waiting` } });
      expect(dest('a').getAttribute('aria-label')).toBe('Slot a, 1 waiting');
    });

    it('narrows the quiet pill at its cap, so that it does not cover the badge beside it', () => {
      show({ destinations: [slot('a', { quietBadge: 99 }), slot('b', { quietBadge: 100 })] });
      const sides = (id: string) => styleOf(screen.getByTestId(`section-nav-dest-${id}-badge-quiet`).firstElementChild as Element).paddingLeft;
      expect([sides('a'), sides('b')]).toEqual(['6px', '3px']);
    });

    it('names the quiet count in the slot’s own words when it has them', () => {
      show({ destinations: [slot('a', { quietBadge: 4, quietBadgeLabel: (n) => `${n} in the kitchen` })] });
      expect(dest('a').getAttribute('aria-label')).toBe('Slot a, 4 in the kitchen');
    });
  });

  describe('compact', () => {
    it('drops every caption and keeps every name', () => {
      show({ compact: true, destinations: [slot('a')], primary: act() });
      expect(screen.queryAllByText('Slot a')).toHaveLength(0);
      expect(screen.queryAllByText('Pay all')).toHaveLength(0);
      expect(screen.getByRole('button', { name: 'Slot a' })).toBe(dest('a'));
      expect(screen.getByRole('button', { name: 'Pay all' })).toBe(primary());
    });

    it('is a size down', () => {
      const size = () => [styleOf(nav()).height, styleOf(screen.getByTestId('section-nav-primary-disc')).width];
      const { unmount } = show({ primary: act() });
      expect(size()).toEqual(['78px', '52px']);
      unmount();
      show({ primary: act(), compact: true });
      expect(size()).toEqual(['60px', '40px']);
    });
  });

  it('keeps the raised button inside the bar’s own box, uncut, and gives the strip back to the page', () => {
    show({ primary: act() });
    expect(primary().parentElement).toBe(nav());
    expect(styleOf(nav()).marginTop).toBe('-18px');
    expect(styleOf(primary()).marginTop).not.toMatch(/^-/);
    for (let box: HTMLElement | null = primary(); box && box !== nav().parentElement; box = box.parentElement)
      expect(styleOf(box).overflow).not.toBe('hidden');
  });

  it('starts its paper under the lifted strip, so the page shows beside the raised button', () => {
    show({ primary: act() });
    expect(styleOf(screen.getByTestId('section-nav-surface')).top).toBe('18px');
  });

  it('leaves the strip beside the raised button to the page: the bar takes no touch, the slots start under it', () => {
    show({ destinations: [slot('a')], primary: act() });
    expect(styleOf(nav()).pointerEvents).toBe('none');
    expect(styleOf(dest('a')).pointerEvents).toBe('auto');
    expect(styleOf(primary()).pointerEvents).toBe('auto');
    // The lift, and the hairline above the paper.
    expect(styleOf(dest('a').parentElement as HTMLElement).marginTop).toBe('19px');
  });

  it('inks an icon in the slot’s colour, unless the icon brings its own', () => {
    show({
      destinations: [
        slot('plain', { icon: <Icon glyph={AddGlyph} testID="plain" /> }),
        slot('own', { icon: <Icon glyph={AddGlyph} color="#123456" testID="own" /> }),
      ],
    });
    expect(screen.getByTestId('own').getAttribute('fill')).toBe('#123456');
    expect(screen.getByTestId('plain').getAttribute('fill')).toBe(createUiTheme().palette.text.secondary);
  });

  it('draws the house icon at the bar’s size: 22 in a slot, 26 in the raised button', () => {
    show({
      destinations: [slot('a', { icon: <Icon glyph={AddGlyph} size={40} testID="slot-icon" /> })],
      primary: act({ icon: <Icon glyph={AddGlyph} size={40} testID="act-icon" /> }),
    });
    const widths = ['slot-icon', 'act-icon'].map((id) => screen.getByTestId(id).getAttribute('width'));
    expect(widths).toEqual(['22', '26']);
  });

  it('stops growing a caption with the reader’s text size at 1.3 times', () => {
    show({ destinations: [slot('a')], primary: act() });
    expect(capOf('Slot a')).toEqual([1.3]);
    expect(capOf('Pay all')).toEqual([1.3]);
  });

  it('draws a slot, and the count that overhangs it, over the raised button beside it', () => {
    show({ destinations: [slot('a', { badge: 120 })], primary: act() });
    expect(styleOf(dest('a').parentElement as HTMLElement).zIndex).toBe('1');
    expect(styleOf(primary()).zIndex).not.toBe('1');
  });

  it('ends a long label in an ellipsis on one line', () => {
    show({ destinations: [slot('a', { label: 'Mesas e comandas abertas' })] });
    const style = styleOf(screen.getByText('Mesas e comandas abertas'));
    expect([style.whiteSpace, style.textOverflow, style.overflowX]).toEqual(['nowrap', 'ellipsis', 'hidden']);
    // Two cut labels side by side keep room between them.
    expect([style.paddingLeft, style.paddingRight]).toEqual(['4px', '4px']);
  });

  it('ends a long caption under the raised button in an ellipsis on one line', () => {
    show({ primary: act({ label: 'Receber todas as comandas' }) });
    const style = styleOf(screen.getByText('Receber todas as comandas'));
    expect([style.whiteSpace, style.textOverflow, style.overflowX]).toEqual(['nowrap', 'ellipsis', 'hidden']);
  });

  it('draws the ring on the control the keyboard is on: inside a slot, round the raised button', () => {
    const focusVisible = vi.spyOn(Element.prototype, 'matches').mockReturnValue(true);
    show({ destinations: [slot('a')], primary: act() });
    const disc = screen.getByTestId('section-nav-primary-disc');
    for (const [control, ring, offset] of [[dest('a'), dest('a'), '-2px'], [primary(), disc, '2px']] as const) {
      fireEvent.focusIn(control);
      expect([ring.style.outlineWidth, ring.style.outlineOffset]).toEqual(['2px', offset]);
      fireEvent.focusOut(control);
      expect(ring.style.outlineWidth).toBe('0px');
    }
    // One ring only: the column under the disc turns the browser's own off.
    fireEvent.focusIn(primary());
    expect([primary().style.outlineStyle, primary().style.outlineWidth]).toEqual(['solid', '0px']);
    focusVisible.mockRestore();
  });

  describe('sectionNavBarInset', () => {
    it('is the bar’s height alone where the host reports no launch metrics', () => {
      expect(sectionNavBarInset()).toBe(60);
      expect(sectionNavBarInset(undefined, { compact: true })).toBe(48);
    });

    describe('with a safe area at launch', () => {
      beforeEach(() => {
        launch.metrics = { insets: { bottom: 34 } };
      });

      it('adds it to the bar’s height', () => {
        expect(sectionNavBarInset()).toBe(94);
        expect(sectionNavBarInset(undefined, { compact: true })).toBe(82);
      });

      it('takes the inset it is given over the one at launch, 0 included', () => {
        expect(sectionNavBarInset(undefined, { bottomInset: 21 })).toBe(81);
        expect(sectionNavBarInset(undefined, { bottomInset: 0 })).toBe(60);
      });
    });

    it.each([
      [false, undefined],
      [true, undefined],
      [false, act()],
      [true, act()],
    ])('is the room the bar takes of the column (compact %s)', (compact, raised) => {
      show({ compact, primary: raised }, { bottom: 21 });
      const style = styleOf(nav());
      const takes = parseFloat(style.height) + parseFloat(style.marginTop);
      expect(takes).toBe(sectionNavBarInset(undefined, { compact, bottomInset: 21 }));
      expect(style.paddingBottom).toBe('21px');
    });
  });

  describe.each(['light', 'dark'] as const)('label contrast in %s', (mode) => {
    const paper = createUiTheme({ mode }).palette.background.paper;
    /** The label's ink as it lands on the paper: a translucent one is laid over it. */
    const ratio = (ink: string) => getContrastRatio(blend(paper, ink, decomposeColor(ink).values[3] ?? 1), paper);

    it('reads at rest, lit, and under the raised button', () => {
      show({ destinations: [slot('rest'), slot('lit', { active: true })], primary: act() }, { mode });
      const inks = [labelOf('rest').color, labelOf('lit').color, styleOf(within(primary()).getByText('Pay all')).color];
      for (const ink of inks) expect(ratio(ink)).toBeGreaterThanOrEqual(4.5);
    });

    it.each(['disabled', 'loading'] as const)('is the theme’s disabled ink while %s, dimmed or not', (state) => {
      const off = { [state]: true, dimmed: true };
      show({ destinations: [slot('off', { [state]: true }), slot('both', off)], primary: act(off) }, { mode });
      const { disabled } = createUiTheme({ mode }).palette.text;
      const expected = ratio(disabled);
      expect(ratio(labelOf('off').color)).toBeCloseTo(expected, 1);
      expect(ratio(labelOf('both').color)).toBeCloseTo(expected, 1);
      expect(ratio(styleOf(within(primary()).getByText('Pay all')).color)).toBeCloseTo(expected, 1);
    });

    it.each([4.5, 7])('holds the theme’s %s while dimmed, in a slot and under the raised button', (text) => {
      show({ destinations: [slot('why', { dimmed: true })], primary: act({ dimmed: true }) }, Object.assign(createUiTheme({ mode }), { contrast: { text } }));
      expect(ratio(labelOf('why').color)).toBeGreaterThanOrEqual(text);
      expect(ratio(styleOf(within(primary()).getByText('Pay all')).color)).toBeGreaterThanOrEqual(text);
    });
  });

  it('keeps, while dimmed, a disabled ink that already reads', () => {
    const theme = createUiTheme();
    theme.palette.text = { ...theme.palette.text, disabled: '#595959' };
    show({ destinations: [slot('why', { dimmed: true })], primary: act({ dimmed: true }) }, theme);
    expect(decomposeColor(labelOf('why').color).values).toEqual([89, 89, 89]);
    expect(decomposeColor(styleOf(within(primary()).getByText('Pay all')).color).values).toEqual([89, 89, 89]);
  });

  describe('the room for the last slot’s count', () => {
    const long = act({ label: 'Adicionar itens' });
    const four = (badge?: SectionNavDestination['badge']) => [slot('a'), slot('b', { badge: 120 }), slot('c'), slot('d', { badge })];
    const cell = (id: string) => styleOf(dest(id).parentElement as HTMLElement);
    /** Lays the bar out at `width`: jsdom has no layout of its own to report. */
    const layOut = (width: number) => {
      const bar = nav() as HTMLElement & { __reactLayoutHandler?: (event: unknown) => void };
      act_(() => bar.__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y: 0, width, height: 60 } }, timeStamp: 0 }));
    };
    const capAt = (width: number) => {
      layOut(width);
      return parseFloat(styleOf(primary()).maxWidth);
    };

    it.each([
      [120, 90],
      [42, 81],
      [7, 73],
      ['!', 70],
    ] as const)('is kept for %s', (badge, least) => {
      show({ destinations: four(badge), primary: long });
      const room = parseFloat(cell('d').minWidth);
      expect(room).toBeGreaterThanOrEqual(least);
      expect(room).toBeLessThan(least + 3);
      expect(cell('a').minWidth).toBe('0px');
    });

    it('comes out of the caption at 320, and the other slots stay 44 or more', () => {
      show({ destinations: four(120), primary: long });
      const cap = capAt(320);
      expect(cap).toBeGreaterThanOrEqual(60);
      expect(cap).toBeLessThan(90);
      expect((320 - cap - parseFloat(cell('d').minWidth)) / 3).toBeGreaterThanOrEqual(44);
    });

    it('takes nothing off the caption at 390', () => {
      show({ destinations: four(120), primary: long });
      expect(capAt(390)).toBeGreaterThan(110);
    });

    it('never squeezes the raised button, nor pushes the bar past its width', () => {
      show({ destinations: [slot('z'), ...four(120)], primary: long });
      expect(capAt(320)).toBe(60);
    });

    it.each([undefined, 0])('is not asked for by a count of %s: the bar is drawn as before', (badge) => {
      show({ destinations: four(badge), primary: long });
      for (const id of ['a', 'b', 'c', 'd']) expect([cell(id).minWidth, cell(id).flexGrow]).toEqual(['0px', '1']);
      expect(styleOf(primary()).maxWidth).toBe('40%');
    });

    /** The bar under a counter of its renders; `draw` gives the last slot another count. */
    const counted = (badge: SectionNavDestination['badge'], action?: SectionNavAction) => {
      const onRender = vi.fn();
      const tree = (last: SectionNavDestination['badge']) => (
        <UiProvider>
          <React.Profiler id="bar" onRender={onRender}>
            <SectionNav layout="bar" label="Bill" destinations={four(last)} primary={action} copy={EN_US_SECTION_NAV_COPY} />
          </React.Profiler>
        </UiProvider>
      );
      const { rerender } = render(tree(badge));
      onRender.mockClear();
      return { onRender, draw: (last: SectionNavDestination['badge']) => rerender(tree(last)) };
    };

    it.each([
      ['no count', undefined, long],
      ['no raised button', 120, undefined],
    ] as const)('renders nothing again for its width with %s', (_, badge, action) => {
      const { onRender } = counted(badge, action);
      layOut(320);
      expect(onRender).not.toHaveBeenCalled();
    });

    it('measures the bar it was laid out in for a count that arrives later', () => {
      const { onRender, draw } = counted(undefined, long);
      layOut(390);
      draw(120);
      expect(onRender).toHaveBeenCalled();
      const arrived = parseFloat(styleOf(primary()).maxWidth);
      expect(arrived).toBeGreaterThan(110);
      expect(arrived).toBe(capAt(390));
    });
  });

  it('refuses in its types what the native bar does not draw', () => {
    const menu = { label: 'New', icon, title: 'New', groups: [] };
    const base = { label: 'Operations', destinations: [], copy: EN_US_SECTION_NAV_COPY };
    // @ts-expect-error the rail is the web's alone
    const rail: SectionNavProps = { ...base, layout: 'rail' };
    // @ts-expect-error a menu primary is the web's alone
    const menuPrimary: SectionNavProps = { ...base, layout: 'bar', primary: menu };
    // @ts-expect-error the `more` slot is the web's alone
    const more: SectionNavProps = { ...base, layout: 'bar', more: menu };
    // @ts-expect-error `back` is the rail's
    const back: SectionNavProps = { ...base, layout: 'bar', back: { label: 'Back' } };
    // @ts-expect-error `heading` is the rail's
    const heading: SectionNavProps = { ...base, layout: 'bar', heading: 'Shift' };
    expect([rail, menuPrimary, more, back, heading]).toHaveLength(5);
  });
});
