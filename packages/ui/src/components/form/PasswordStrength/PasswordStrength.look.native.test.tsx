import { act, cleanup, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo } from 'react-native';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PasswordStrength } from './PasswordStrength.native';
import type { PasswordStrengthProps } from './PasswordStrength.types.native';
import { PT_BR_PASSWORD_STRENGTH_COPY as copy } from '../../../pt-BR.form';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

/** What each part is drawn with, in the numbers the web writes: MUI's sizes and this component's own. */
type Mode = 'light' | 'dark';
const WEAK = 'Senha';
const { palette } = createUiTheme({ mode: 'light' });
const ui = (props: Partial<PasswordStrengthProps>, mode: Mode = 'light') => (
  <UiProvider theme={{ mode }}>
    <PasswordStrength copy={copy} value={WEAK} data-testid="senha" {...props} />
  </UiProvider>
);
const draw = async (props: Partial<PasswordStrengthProps> = {}, mode?: Mode) => {
  render(ui(props, mode));
  await act(async () => {});
};
/** A colour as the DOM writes it. */
const paint = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};
/**
 * What the part has for each property named, so a missing one fails. Its own style first: jsdom lets a
 * class of react-native-web win over it, and a browser does not.
 */
const expectLook = (part: Element | null | undefined, look: Record<string, string>): void => {
  const own = (part as HTMLElement).style;
  const drawn = getComputedStyle(part as Element);
  const has = (name: string): string => own.getPropertyValue(name) || drawn.getPropertyValue(name);
  expect(Object.fromEntries(Object.keys(look).map((name) => [name, has(name)]))).toEqual(look);
};
const COVERS = { position: 'absolute', top: '0px', right: '0px', bottom: '0px', left: '0px' };
const round = (radius: number) => ({ 'border-top-left-radius': `${radius}px`, 'border-bottom-right-radius': `${radius}px` });
const caption = { 'font-size': '12px', 'line-height': '19.92px' };
/** A line height comes out of a product: two decimals are enough. */
const expectType = (part: Element | undefined, type: { 'font-size': string; 'line-height': string }, look: Record<string, string>): void => {
  expectLook(part, { 'font-size': type['font-size'], ...look });
  expect(parseFloat((part as HTMLElement).style.lineHeight)).toBeCloseTo(parseFloat(type['line-height']));
};
const box = () => screen.getByTestId('senha');
const pill = () => screen.getByTestId('strength-pill');
const meter = () => screen.getByRole('progressbar');
const attributes = (element: Element | null | undefined, ...names: string[]) => names.map((name) => element?.getAttribute(name));

beforeEach(() => {
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PasswordStrength (native): the look of the box', () => {
  it('is a full-width card, its parts 16 pixels apart', async () => {
    await draw();
    expectLook(box(), {
      width: '100%',
      padding: '16px 16px 16px 16px',
      gap: '16px',
      'overflow-x': 'hidden',
      'border-top-width': '1px',
      'border-top-color': alpha(palette.divider, 0.18),
      ...round(8),
    });
  });

  it('is papered from corner to corner, and the bar from left to right, each over its whole box', async () => {
    await draw();
    const [paper, bar] = Array.from<Element>(document.querySelectorAll('linearGradient')) as [Element, Element];
    expect(attributes(paper, 'x1', 'y1', 'x2', 'y2')).toEqual(['0', '0', '1', '1']);
    expect(attributes(bar, 'x1', 'y1', 'x2', 'y2')).toEqual(['0', '0', '1', '0']);
    expect([...paper.children].map((stop) => attributes(stop, 'offset', 'stop-color', 'stop-opacity'))).toEqual([
      ['0', palette.background.paper, '0.8'],
      ['1', palette.background.paper, '0.6'],
    ]);
    for (const gradient of [paper, bar]) {
      const svg = gradient.closest('svg');
      expect(attributes(svg, 'width', 'height', 'viewBox', 'preserveAspectRatio')).toEqual(['100%', '100%', '0 0 1 1', 'none']);
      expectLook(svg, COVERS);
      expect(attributes(svg?.querySelector('rect'), 'width', 'height', 'fill')).toEqual(['1', '1', `url(#${gradient.id})`]);
    }
  });

  it('gives each gradient a name of its own that `url(#…)` can carry', async () => {
    const host = document.body.appendChild(document.createElement('div'));
    // React 18 writes `:r0:` and an early 19 `«r0»`; a prefix puts both in whatever this React writes.
    const root = createRoot(host, { identifierPrefix: ':«»' });
    await act(async () => root.render(ui({ variant: 'steps' })));
    const ids = [...host.querySelectorAll('linearGradient')].map(({ id }) => id);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(3);
    for (const id of ids) expect(id).toMatch(/^\w+$/);
    await act(async () => root.unmount());
    host.remove();
  });

  it('is named for the tools that list components', () => {
    expect(PasswordStrength.displayName).toBe('PasswordStrength');
  });
});

describe('PasswordStrength (native): the look of the heading', () => {
  it('puts the name and the band at the two ends, and lets both wrap', async () => {
    await draw();
    const status = screen.getByTestId('strength-status');
    expectLook(status.parentElement, {
      'flex-direction': 'row',
      'flex-wrap': 'wrap',
      'justify-content': 'space-between',
      'align-items': 'center',
    });
    expectLook(status, { 'max-width': '100%' });
    expectType(screen.getByText(copy.strengthHeading), { 'font-size': '14px', 'line-height': '20.02px' }, {
      'flex-shrink': '1',
      color: palette.text.secondary,
    });
  });

  it('draws the band as MUI draws a small chip, that a long word cannot push out', async () => {
    await draw();
    expectLook(pill(), {
      'flex-direction': 'row',
      'align-items': 'center',
      'max-width': '100%',
      'min-height': '24px',
      'border-top-width': '1px',
      ...round(16),
    });
    expectLook(pill().firstElementChild, { 'margin-left': '4px', 'margin-right': '-4px' });
    expectType(within(pill()).getByText(copy.bands.weak), { 'font-size': '13px', 'line-height': '20.02px' }, {
      'letter-spacing': '0px',
      'padding-left': '8px',
      'padding-right': '8px',
      'font-weight': '600',
      'flex-shrink': '1',
    });
  });

  it.each([
    ['light', 700],
    ['dark', 300],
  ] as const)('inks the icon of the band as a chip with no colour, in %s', async (mode, shade) => {
    await draw({}, mode);
    expect(screen.getByTestId('icon-Warning').getAttribute('fill')).toBe(createUiTheme({ mode }).palette.grey[shade]);
  });
});

describe('PasswordStrength (native): the look of the meter', () => {
  it('slides the fill inside a track that clips it', async () => {
    await draw();
    const fill = screen.getByTestId('strength-bar-fill');
    expectLook(fill.parentElement, {
      height: '8px',
      'overflow-x': 'hidden',
      'background-color': alpha(palette.action.disabled, 0.1),
      ...round(4),
    });
    expectLook(fill, { position: 'absolute', top: '0px', bottom: '0px', width: '100%', 'overflow-x': 'hidden', ...round(4) });
    expectLook(meter(), { 'align-self': '' });
  });

  it('centres the figure in the dial, which keeps its own width', async () => {
    await draw({ variant: 'circular' });
    expectLook(meter(), { 'align-self': 'flex-start' });
    const dial = meter().firstElementChild as Element;
    const centred = { 'align-items': 'center', 'justify-content': 'center' };
    expectLook(dial, { width: '80px', height: '80px', ...round(40), ...centred });
    const [ring, arc, centre] = [...dial.children];
    expectLook(ring, COVERS);
    expectLook(arc, COVERS);
    expectLook(centre, { width: '64px', height: '64px', 'background-color': paint(palette.background.paper), ...round(32), ...centred });
    expectType(screen.getByText('35%'), { 'font-size': '20px', 'line-height': '32px' }, {
      'font-weight': 'bold',
      color: palette.text.primary,
    });
  });

  it('shares the row among the steps, each clipped inside its shadow', async () => {
    await draw({ variant: 'steps' });
    expectLook(meter().firstElementChild, { 'flex-direction': 'row', gap: '8px' });
    for (const step of [screen.getByTestId('strength-step-completed'), screen.getByTestId('strength-step-active')]) {
      expectLook(step, { 'flex-grow': '1', height: '6px', 'overflow-x': '', ...round(3) });
      expectLook(step.firstElementChild, { ...COVERS, 'overflow-x': 'hidden', ...round(3) });
    }
    expectLook(screen.getAllByTestId('strength-step-idle')[0], { 'flex-grow': '1', height: '6px', ...round(3) });
  });
});

describe('PasswordStrength (native): the look of the lists', () => {
  const heading = { 'font-weight': '500', color: palette.text.secondary };

  it('spaces the requirements, each on one line with its icon', async () => {
    await draw();
    const list = screen.getByRole('list');
    expectLook(list, { gap: '8px' });
    expectLook(list.parentElement, { gap: '8px' });
    expectType(screen.getByText(copy.requirementsHeading), caption, heading);
    const [unmet, met] = within(list).getAllByRole('listitem') as [HTMLElement, HTMLElement];
    expectLook(met, {
      'flex-direction': 'row',
      'align-items': 'center',
      gap: '8px',
      'padding-top': '6px',
      'padding-left': '8px',
      ...round(4),
    });
    for (const row of [unmet, met]) {
      const [label, state] = [...row.querySelectorAll('[dir]')];
      expectType(label, caption, { 'flex-shrink': '1', color: palette.text.primary });
      // Heard, not seen.
      expectLook(state, { position: 'absolute', width: '1px', height: '1px', 'overflow-x': 'hidden' });
    }
    const icon = (row: Element) => attributes(row.querySelector('svg'), 'width', 'fill', 'data-testid');
    expect(icon(met)).toEqual(['16', palette.success.main, 'check-icon']);
    expect(icon(unmet)).toEqual(['16', palette.text.disabled, 'close-icon']);
    // The mark itself, not only its test id.
    expect(met.querySelector('path')?.getAttribute('d')).not.toBe(unmet.querySelector('path')?.getAttribute('d'));
  });

  it('indents the tips, in the colour of a warning', async () => {
    await draw({ showSuggestions: true });
    const title = screen.getByText(copy.suggestionsHeading);
    expectType(title, caption, heading);
    expectLook(title.parentElement, { gap: '8px' });
    expectType(screen.getByText(`• ${copy.suggestions.numbers}`), caption, {
      'margin-left': '16px',
      color: paint(palette.warning.main),
    });
  });
});
