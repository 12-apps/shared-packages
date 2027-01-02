// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import type { JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Icon } from '@12-apps/ui/icons';
import { createTheme, ThemeProvider } from '@12-apps/ui/mui/styles';

import type { AttentionSeverity } from '../core';
import { AttentionButton, AttentionOthersButton } from '../react/attention-button';
import { AttentionCollapseSpot, AttentionFoldedEmpty } from '../react/attention-collapsible';
import { AttentionDock, type AttentionDockProps } from '../react/attention-dock';
import { AttentionTab, type AttentionTabProps } from '../react/attention-tab';

/**
 * What the button, its "+N", the tab, the "−" and the dock look like in a browser, in the numbers the web has always
 * drawn (FUT-9324): a port to neutral props may move none of them. In MUI's own theme, so a colour is the theme's.
 */
const CALM = 'rgb(46, 125, 50)';
const LATE = 'rgb(237, 108, 2)';
const DEEP = 'rgb(185, 84, 2)';
const WHITE = 'rgb(255, 255, 255)';
const INK = 'rgba(0, 0, 0, 0.87)';
const LIFT = '0 2px 6px rgba(0, 0, 0, 0.18)';
const OVER = { position: 'absolute', top: '0rem', right: '0rem', bottom: '0rem', left: '0rem' } as const;
const CENTRED = { display: 'flex', alignItems: 'center', justifyContent: 'center' } as const;
const noop = (): void => undefined;

afterEach(cleanup);

const css = (element: Element): CSSStyleDeclaration => getComputedStyle(element);

/** Of `element`'s style, the keys `said` names: a plain object, so a mismatch prints. */
const same = (element: Element, said: Partial<CSSStyleDeclaration>): void => {
  const style = css(element);
  expect(Object.fromEntries(Object.keys(said).map((key) => [key, style[key as keyof CSSStyleDeclaration]]))).toEqual(said);
};

/** The element at `steps` of children under `from`. */
function at(from: Element, ...steps: number[]): Element {
  return steps.reduce((element, step) => {
    const next = element.children[step];
    if (next === undefined) throw new Error(`<${element.tagName}> has no child ${step}`);
    return next;
  }, from);
}

/** What emotion wrote for `element` under `state` (`:focus-visible`, `::before`): jsdom computes neither. */
function ruleOf(element: Element, state: string): string {
  const rules = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
  return [...element.classList].map((name) => rules.split(`.${name}${state}{`)[1]?.split('}')[0]).find(Boolean) ?? '';
}

/** What it draws from each screen width up, which jsdom does not compute either. */
function byWidth(element: Element): string[] {
  const rules = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
  return [...rules.matchAll(/@media \(min-width:(\w+)\)\{\.([\w-]+)\{([^}]+)\}/gu)]
    .filter(([, , name]) => name !== undefined && element.classList.contains(name))
    .map(([, from, , drawn]) => `${from}: ${drawn}`);
}

/** The outline it draws under the keyboard: its width, its colour and how far off. */
const focusRing = (element: Element): string[] =>
  ['width', 'color', 'offset'].map((part) => ruleOf(element, ':focus-visible').split(`outline-${part}:`)[1]?.split(';')[0] ?? '');

/** One of the two halos: its colour, where it grows from, and its beat. */
function haloOf(element: Element, half: '::before' | '::after'): (string | undefined)[] {
  const rule = ruleOf(element, half);
  const [, colour] = /background-color:([^;]+);/u.exec(rule) ?? [];
  const [, origin] = /transform-origin:([^;]+);/u.exec(rule) ?? [];
  const [, beat] = /;animation:[\w-]+ ([^;]+) infinite;/u.exec(rule) ?? [];
  return [colour, origin, beat];
}

const press = (severity: AttentionSeverity, progress: number): HTMLElement => {
  render(<AttentionButton entry={{ severity, progress }} icon={<Icon name="NotificationsActive" />} waited="7 min" label="Next" onOpen={noop} />);
  return screen.getByTestId('attention-button');
};

describe('the open button in a browser', () => {
  it('is a round button 64px wide, in the fill of its severity', () => {
    const button = press('late', 0.5);
    same(button, {
      width: '64px',
      height: '64px',
      flexShrink: '0',
      padding: '0px',
      borderRadius: '50%',
      borderWidth: '0px',
      borderStyle: 'solid',
      position: 'relative',
      cursor: 'pointer',
      backgroundColor: LATE,
    });
    expect(focusRing(button)).toEqual(['2px', '#1976d2', '4px']);
    expect(['type', 'aria-haspopup', 'data-ui-overlay'].map((name) => button.getAttribute(name))).toEqual(['button', 'dialog', '']);
  });

  it('draws its ring, its glyph and its minutes over the disc, the minutes under the glyph', () => {
    const face = at(press('calm', 0.2), 0);
    same(face, { ...OVER, display: 'flex', flexDirection: 'row', boxShadow: 'none' });
    expect([face.getAttribute('data-outline'), face.getAttribute('aria-hidden')]).toEqual(['none', 'true']);
    same(at(face, 0), { fontSize: '64px', color: WHITE });
    const middle = at(face, 1);
    same(middle, { ...OVER, ...CENTRED, flexDirection: 'row' });
    same(at(middle, 0), { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1px' });
    same(at(middle, 0, 0), { color: WHITE });
    expect(ruleOf(at(middle, 0, 0), ' svg')).toBe('width:22px;height:22px;');
    const minutes = screen.getByText('7 min');
    expect(minutes.tagName).toBe('STRONG');
    same(minutes, { color: WHITE, fontSize: '12px', fontWeight: '700', lineHeight: '1', letterSpacing: '0em', whiteSpace: 'nowrap' });
  });

  it('draws the ring faint all round, and whole over the share spent', () => {
    const ring = at(press('calm', 0.2), 0, 0);
    expect(ring.getAttribute('viewBox')).toBe('0 0 64 64');
    const circles = [...ring.children];
    expect(circles.map((circle) => ['r', 'stroke-width', 'stroke-opacity'].map((name) => circle.getAttribute(name)))).toEqual([
      ['29', '4', '0.32'],
      ['29', '4', null],
    ]);
    const [, spent] = circles;
    const [drawn, whole] = spent?.getAttribute('stroke-dasharray')?.split(' ').map(Number) ?? [];
    expect((drawn ?? 0) / (whole ?? 1)).toBeCloseTo(0.2, 5);
  });

  it('a calm one stays still: nothing under its face, and nothing shakes', () => {
    const button = press('calm', 0.2);
    expect(button.children).toHaveLength(1);
    expect(css(button).backgroundColor).toBe(CALM);
    expect(at(button, 0, 1, 0).tagName).toBe('SPAN');
    expect(css(at(button, 0, 1, 0)).animation).toBe('');
  });

  it('a calm one past 40% of its time pulses slowly, with one halo', () => {
    const halos = at(press('calm', 0.5), 0);
    expect(haloOf(halos, '::before')).toEqual(['#2e7d32', 'center', '3000ms ease-out 0ms']);
    expect(ruleOf(halos, '::after')).toBe('');
  });

  it('a late one pulses from its centre, one halo half a beat after the other', () => {
    const halos = at(press('late', 1.3), 0);
    same(halos, { ...OVER, borderRadius: '50%' });
    expect(halos.getAttribute('aria-hidden')).toBe('true');
    expect(haloOf(halos, '::before')).toEqual(['#ed6c02', 'center', '1800ms ease-out 0ms']);
    expect(haloOf(halos, '::after')).toEqual(['#ed6c02', 'center', '1800ms ease-out 900ms']);
  });

  it('a spent one pulses faster, shakes, and wears a band of its fill past a gap', () => {
    const button = press('spent', 1);
    const [halos, band, gap, disc, face] = [0, 1, 2, 3, 4].map((step) => at(button, step));
    if (!halos || !band || !gap || !disc || !face) throw new Error('the spent button lacks a layer');
    expect(haloOf(halos, '::before')).toEqual([DEEP, 'center', '1000ms ease-out 0ms']);
    const round = { position: 'absolute', borderRadius: '50%' };
    same(band, { ...round, top: '-0.4375rem', left: '-0.4375rem', backgroundColor: DEEP });
    same(gap, { ...round, top: '-0.1875rem', left: '-0.1875rem', backgroundColor: WHITE });
    same(disc, { ...round, top: '0rem', left: '0rem', backgroundColor: DEEP });
    expect([band, gap, disc].map((layer) => layer.getAttribute('aria-hidden'))).toEqual(['true', 'true', 'true']);
    expect(face.getAttribute('data-outline')).toBe('double');
    expect(ruleOf(at(face, 1, 0), '')).toMatch(/;animation:[\w-]+ 2\.2s ease-in-out infinite 0s;/u);
    expect(at(face, 1, 0).textContent).toBe('7 min');
  });
});

describe('the "+N" in a browser', () => {
  const ball = (severity: AttentionSeverity): HTMLElement => {
    render(<AttentionOthersButton count={3} severity={severity} label="3 more" expanded={false} onClick={noop} />);
    return screen.getByTestId('attention-others');
  };

  it('is a white ball 40px tall, its edge and its number in the colour of the worst', () => {
    const late = ball('late');
    same(late, {
      ...CENTRED,
      position: 'relative',
      zIndex: '1',
      minWidth: '40px',
      height: '40px',
      padding: '0px 8px',
      borderRadius: '20px',
      borderWidth: '1.5px',
      borderStyle: 'solid',
      borderColor: LATE,
      boxShadow: LIFT,
      cursor: 'pointer',
      fontSize: '12px',
      backgroundColor: WHITE,
    });
    expect(focusRing(late)).toEqual(['2px', '#1976d2', '2px']);
    expect(['type', 'aria-haspopup', 'data-ui-overlay'].map((name) => late.getAttribute(name))).toEqual(['button', 'dialog', '']);
    same(at(late, 0), { color: LATE, fontWeight: '700', lineHeight: '1.5' });
  });

  it('takes the deeper step for a spent one', () => {
    const spent = ball('spent');
    expect([css(spent).borderColor, css(at(spent, 0)).color]).toEqual([DEEP, DEEP]);
  });
});

describe('the shadow in a browser', () => {
  it('is of the host theme\'s words, light where its words are', () => {
    render(
      <ThemeProvider theme={createTheme({ palette: { mode: 'dark', text: { primary: '#f0e0d0' } } })}>
        <AttentionOthersButton count={3} severity="late" label="3 more" expanded={false} onClick={noop} />
        <AttentionTab count={2} worst="late" pulse="still" label="2 waiting" zIndex={1150} onExpand={noop} />
      </ThemeProvider>,
    );
    expect(css(screen.getByTestId('attention-others')).boxShadow).toBe('0 2px 6px rgba(240, 224, 208, 0.18)');
    expect(css(screen.getByTestId('attention-tab')).boxShadow).toBe('-2px 0 6px rgba(240, 224, 208, 0.22)');
  });
});

describe('the tab in a browser', () => {
  const tab = (props: Partial<AttentionTabProps>): HTMLElement => {
    render(<AttentionTab count={2} worst="late" pulse="still" label="2 waiting" zIndex={1150} onExpand={noop} {...props} />);
    return screen.getByTestId('attention-tab');
  };
  const FLOATING = { side: 'left', x: 0.5, y: 0.5 } as const;

  it('is half a disc 40 by 80 flush with the right edge, its count a little off it', () => {
    const half = tab({ pulse: 'strong' });
    same(half, {
      position: 'fixed',
      zIndex: '1150',
      width: '40px',
      height: '80px',
      padding: '0px 0px 0px 3px',
      borderTopLeftRadius: '40px',
      borderBottomLeftRadius: '40px',
      borderRadius: '0px',
      borderWidth: '0px',
      borderStyle: 'solid',
      boxShadow: '-2px 0 6px rgba(0, 0, 0, 0.22)',
      backgroundColor: WHITE,
    });
    expect(ruleOf(half, '')).toContain('background-image:linear-gradient(180deg, #ed6c02, #ed6c02);');
    expect(focusRing(half)).toEqual(['2px', '#1976d2', '2px']);
    expect([half.getAttribute('data-ui-overlay'), half.getAttribute('data-free')]).toEqual(['', null]);
  });

  it('keeps 16px over the foot of a low screen, or what its host gives', () => {
    expect(ruleOf(tab({}), '')).toContain('calc(100vh - 16px - 80px)');
    cleanup();
    expect(ruleOf(tab({ bottom: '90px' }), '')).toContain('calc(100vh - 90px - 80px)');
  });

  it('pulses out of the edge it is flush with, in its own shape', () => {
    const halos = at(tab({ pulse: 'strong' }), 0);
    same(halos, { ...OVER, borderTopLeftRadius: '40px', borderRadius: '0px' });
    expect(halos.getAttribute('aria-hidden')).toBe('true');
    expect(haloOf(halos, '::before')).toEqual(['#ed6c02', 'right center', '1800ms ease-out 0ms']);
    cleanup();
    expect(haloOf(at(tab({ pulse: 'strong', spot: { side: 'left', y: 0.5 } }), 0), '::before')[1]).toBe('left center');
  });

  it('on the left is the same, turned about, and prints no more than two digits', () => {
    const left = tab({ count: 100, spot: { side: 'left', y: 0.5 } });
    same(left, {
      padding: '0px 3px 0px 0px',
      borderTopRightRadius: '40px',
      borderBottomRightRadius: '40px',
      borderRadius: '0px',
      boxShadow: '2px 0 6px rgba(0, 0, 0, 0.22)',
    });
    same(screen.getByText('99+'), { fontSize: '10px' });
  });

  it('writes its count bold on one line, in the ink of the fill', () => {
    const count = at(tab({}), 0);
    expect(css(count).position).toBe('relative');
    expect([count.tagName, at(count, 0).tagName]).toEqual(['SPAN', 'SPAN']);
    same(at(count, 0), { color: WHITE, fontSize: '13px', fontWeight: '700', lineHeight: '1', letterSpacing: '-0.04em', whiteSpace: 'nowrap' });
  });

  it('with nothing waiting is quiet, and drawn by an edge on its three open sides', () => {
    const bare = tab({ count: 0, worst: null });
    same(bare, { borderTopWidth: '1px', borderBottomWidth: '1px', borderLeftWidth: '1px', borderRightWidth: '0px', borderTopColor: 'rgba(0, 0, 0, 0.6)', backgroundColor: WHITE });
    expect(ruleOf(bare, '')).toContain('linear-gradient(180deg, rgba(0, 0, 0, 0.08), rgba(0, 0, 0, 0.08))');
    expect(css(at(bare, 0, 0)).color).toBe('rgba(0, 0, 0, 0.6)');
    cleanup();
    same(tab({ count: 0, worst: null, spot: { side: 'left', y: 0.5 } }), { borderLeftWidth: '0px', borderRightWidth: '1px' });
  });

  it('away from the edges is a bubble 44px wide, pulsing from its centre', () => {
    const bubble = tab({ worst: 'spent', pulse: 'spent', spot: FLOATING });
    same(bubble, { width: '44px', height: '44px', padding: '0px', borderRadius: '22px', borderWidth: '0px', boxShadow: '0 2px 8px rgba(0, 0, 0, 0.25)' });
    expect(bubble.getAttribute('data-free')).toBe('');
    same(at(bubble, 0), { ...OVER, borderRadius: '22px' });
    expect(haloOf(at(bubble, 0), '::before')).toEqual([DEEP, 'center', '1000ms ease-out 0ms']);
    cleanup();
    expect(css(tab({ count: 0, worst: null, spot: FLOATING })).borderWidth).toBe('1px');
  });
});

describe('the dock in a browser', () => {
  const dock = (children: JSX.Element, props: Partial<AttentionDockProps> = {}): HTMLElement => {
    render(
      <AttentionDock position={null} onMove={noop} {...props}>
        {children}
      </AttentionDock>,
    );
    return screen.getByTestId('attention-dock');
  };
  const WORDS = { tab: () => 'Nothing waits', collapse: 'Fold', empty: 'Nothing to see' };
  const empty = <AttentionFoldedEmpty words={WORDS} onCollapse={noop} />;
  const spot = (below: boolean): JSX.Element => (
    <AttentionCollapseSpot label="Fold" below={below} hidden={false} onCollapse={noop}>
      <i>button</i>
    </AttentionCollapseSpot>
  );

  it('rests 16px over the foot, its things 12px apart, the button last', () => {
    const resting = dock(empty);
    same(resting, { position: 'fixed', zIndex: '1200', display: 'flex', alignItems: 'center', flexDirection: 'row', gap: '12px', bottom: '16px', pointerEvents: 'none', filter: 'none' });
    expect(resting.getAttribute('data-side')).toBe('right');
  });

  it('on the left turns its order about, and keeps the height it was let go at', () => {
    const moved = dock(empty, { position: { side: 'left', y: 0.5 } });
    expect([moved.getAttribute('data-side'), css(moved).flexDirection]).toEqual(['left', 'row-reverse']);
    expect(ruleOf(moved, '')).toContain('top:max(8px, min(calc((100vh - 80px) * 0.5 + 8px), calc(100vh - 16px - 64px)));');
  });

  it('stands 12px off its side on a phone and 24px from `sm` up, at the layer its host gives', () => {
    const resting = dock(empty, { zIndex: 950 });
    expect(css(resting).zIndex).toBe('950');
    expect(byWidth(resting)).toEqual(['0px: right:12px;', '600px: right:24px;']);
  });

  it('can rest at the centre of the foot', () => {
    const centred = dock(empty, { rest: 'center' });
    expect(centred.getAttribute('data-side')).toBe('center');
    same(centred, { left: '50%', bottom: '16px' });
  });

  it('draws the "−" as a white disc 40px wide, its bar 3 thick', () => {
    dock(empty);
    const minus = screen.getByTestId('attention-collapse');
    same(minus, {
      ...CENTRED,
      width: '40px',
      height: '40px',
      flexShrink: '0',
      padding: '0px',
      borderRadius: '50%',
      borderWidth: '1.5px',
      borderStyle: 'solid',
      borderColor: 'rgba(0, 0, 0, 0.3)',
      boxShadow: LIFT,
      cursor: 'pointer',
      backgroundColor: WHITE,
    });
    expect(focusRing(minus)).toEqual(['2px', '#1976d2', '2px']);
    expect([minus.getAttribute('type'), minus.getAttribute('data-ui-overlay')]).toEqual(['button', '']);
    same(at(minus, 0), { fontSize: '12px', color: INK });
    expect(['d', 'stroke-width'].map((name) => at(minus, 0, 0).getAttribute(name))).toEqual(['M4.5 12H19.5', '3']);
  });

  it('writes the empty note in dark ink on white', () => {
    dock(empty);
    const note = screen.getByRole('status');
    same(note, {
      padding: '10px 16px',
      borderRadius: '12px',
      borderWidth: '1px',
      borderStyle: 'solid',
      borderColor: 'rgba(0, 0, 0, 0.12)',
      boxShadow: LIFT,
      fontSize: '14px',
      backgroundColor: WHITE,
    });
    expect([note.getAttribute('data-testid'), note.getAttribute('data-ui-overlay')]).toEqual(['attention-empty', '']);
    same(at(note, 0), { color: INK, fontWeight: '600', lineHeight: '1.5', whiteSpace: 'nowrap' });
  });

  it.each([
    [true, 'below', 'top'],
    [false, 'above', 'bottom'],
  ] as const)('hangs the "−" 6px clear of the button, centred on it: below %s', (below, place, edge) => {
    dock(spot(below));
    const hung = screen.getByTestId('attention-collapse-spot');
    expect(hung.getAttribute('data-place')).toBe(place);
    same(hung, { position: 'absolute', left: '50%', [edge]: 'calc(100% + 6px)' });
    const holder = hung.parentElement;
    if (holder === null) throw new Error('the "−" hangs off nothing');
    same(holder, { position: 'relative', display: 'flex', flexDirection: 'row' });
  });

  it('hands its mounted element to who asks, and null once it is gone', () => {
    const dockRef = vi.fn();
    const drawn = render(<AttentionDock position={null} onMove={noop} dockRef={dockRef}>{empty}</AttentionDock>);
    const mounted = screen.getByTestId('attention-dock');
    expect(dockRef).toHaveBeenLastCalledWith(mounted);
    drawn.rerender(<AttentionDock position={{ side: 'left', y: 0.5 }} onMove={noop} dockRef={dockRef}>{empty}</AttentionDock>);
    expect(dockRef).toHaveBeenCalledTimes(1);
    cleanup();
    expect(dockRef).toHaveBeenLastCalledWith(null);
  });
});
