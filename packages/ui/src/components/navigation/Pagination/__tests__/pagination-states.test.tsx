/** The web `Pagination` where MUI writes a state of its own: a page that is off, and one under the keyboard's focus (FUT-8234). */
import { createTheme } from '@mui/material/styles/index.js';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { webShell } from '../../../../test-utils/__tests__/contrast-shell';
import { pageIn, readingsUnder, type State } from '../../../../test-utils/__tests__/painted-words';
import { createUiTheme } from '../../../../tokens/theme';
import { focusRingStyles } from '../../../form/Button/Button.focus';
import { Pagination } from '../Pagination';
import type { PaginationVariant } from '../Pagination.base';
import { paginationPaint } from '../Pagination.paint';
import { pageStates } from '../Pagination.styles';

const LISTS = ['alone', 'after another'] as const;

/** The same list alone and after another variant's: there its rules come after the ones MUI wrote, and it must look the same. */
const draw = (mode: 'light' | 'dark', variant: PaginationVariant, list: (typeof LISTS)[number], disabled = false) => {
  const theme = createUiTheme({ mode });
  const row = (id: string, drawn: PaginationVariant) => <Pagination pageSizeLabel="Per page" page={2} count={3} onChange={() => undefined} variant={drawn} disabled={disabled} dataTestId={id} />;
  const other = variant === 'rounded' ? 'default' : 'rounded';
  const { getByTestId } = render(webShell.wrap(theme, <>{list === 'alone' ? null : row('other', other)}{row('list', variant)}</>));
  return { theme, idle: getByTestId('list-page-3'), page: { ground: theme.palette.background.default, ink: theme.palette.text.primary }, current: getByTestId('list-page-2') };
};

const groundOf = (element: Element, states: State[] = []): string | undefined => pageIn(states).stated(element, 'background', 'background-color');

/** jsdom keeps the rules of every test before: each one starts from an empty sheet. */
const clear = (): void => {
  cleanup();
  for (const sheet of document.querySelectorAll('style')) sheet.remove();
};

afterEach(clear);
describe.each(['light', 'dark'] as const)('the current page by %s', (mode) => {
  describe.each(LISTS)('in a list drawn %s', (list) => {
    it.each(['default', 'rounded', 'minimal'] as const)('keeps its quiet line while it is off (%s)', (variant) => {
      const { theme, current } = draw(mode, variant, list, true);
      expect(pageIn().stated(current, 'border', 'border-color')).toBe(theme.palette.action.disabledBackground);
    });

    it.each(['default', 'rounded', 'minimal'] as const)('shows the focus, and reads under it (%s)', (variant) => {
      const { page, current } = draw(mode, variant, list);
      expect(groundOf(current, ['focus-visible'])).not.toBe(groundOf(current));
      for (const { ratio } of readingsUnder(current, page, pageIn(['focus-visible']))) expect(ratio).toBeGreaterThanOrEqual(4.5);
    });

    it('keeps the dot in its own colour under the focus, which a ring shows', () => {
      const { theme, current } = draw(mode, 'dots', list);
      expect(groundOf(current)).toBe(theme.palette.primary.main);
      expect(groundOf(current, ['focus-visible'])).toBe(theme.palette.primary.main);
      expect(pageIn(['focus-visible']).stated(current, 'outline')).toContain(theme.palette.text.primary);
    });

    it('keeps an idle dot in its own colour under the focus too', () => {
      const { idle } = draw(mode, 'dots', list);
      expect(groundOf(idle)).toBeTruthy();
      expect(groundOf(idle, ['focus-visible'])).toBe(groundOf(idle));
    });

    it.each(['default', 'rounded', 'minimal'] as const)('reads under the focus on a raised sheet of MUI, which the theme is not told of (%s)', (variant) => {
      const { page, current } = draw(mode, variant, list);
      const raised = { ...page, ground: mode === 'dark' ? '#232323' : '#ffffff' };
      for (const { ratio } of readingsUnder(current, raised, pageIn(['focus-visible']))) expect(ratio).toBeGreaterThanOrEqual(4.5);
    });
  });
});

it('points at the current dot with the hover the theme states, where that one shows enough of a change', () => {
  const theme = createUiTheme({ mode: 'light' });
  expect(paginationPaint(theme, 'dots', 'primary').current.hover).toBe(paginationPaint(theme, 'rounded', 'primary').current.hover);
});

it.each(['default', 'rounded'] as const)('wears the halo of the focus over the shadow of a lifted page (%s)', (variant) => {
  const { idle, current } = draw('light', variant, 'alone');
  const ring = focusRingStyles(createTheme(), 'solid')['&&:focus-visible'] as Record<'boxShadow' | 'transition', string>;
  const worn = (page: Element, states: State[], property: string): string | undefined => pageIn(states).stated(page, property);
  expect(worn(current, ['focus-visible'], 'box-shadow')).toBe(ring.boxShadow);
  expect(worn(idle, ['focus-visible', 'hover'], 'box-shadow')).toBe(ring.boxShadow);
  expect(worn(current, ['focus-visible'], 'transition')).toBe(ring.transition);
  expect(worn(current, [], 'box-shadow')).not.toBe(ring.boxShadow);
});

describe('the current page under a press', () => {
  const theme = createTheme();
  const sheet = (variant: PaginationVariant): string => JSON.stringify(pageStates(variant, 'primary', true)(theme));

  it('keeps its own word in a minimal list, inside a whole ring', () => {
    const press = JSON.stringify(Object.entries(pageStates('minimal', 'primary', true)(theme)).filter(([rule]) => rule.startsWith('@supports')));
    expect(press).toContain('inset 0 0 0 0.125rem currentColor');
    expect(press.replace('"color":"transparent"', '')).not.toMatch(/"(?:color|backgroundColor)"/u);
  });

  it.each(['default', 'rounded'] as const)('takes its ripple under the number on a fill, and no ring inside it (%s)', (variant) => {
    expect(sheet(variant)).toContain('Ripple');
    expect(sheet(variant)).not.toContain('inset 0 0 0');
  });

  it('keeps the ripple of MUI on a dot, which has no number', () => {
    expect(sheet('dots')).not.toContain('Ripple');
  });
});

it('writes no number on a dot, by the rule of the dot itself', () => {
  const { idle } = draw('light', 'dots', 'alone');
  const own = [...document.querySelectorAll('style')].flatMap((style) => [...(style.sheet?.cssRules ?? [])]).filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.selectorText.endsWith('.MuiPaginationItem-page') && idle.matches(rule.selectorText));
  const stated = (name: string): string[] => own.map((rule) => rule.style.getPropertyValue(name)).filter(Boolean);
  expect([stated('font-size'), stated('overflow')]).toEqual([['0'], ['hidden']]);
  expect(stated('text-indent')).toEqual([expect.stringMatching(/^(?:calc\()?-/u)]);
});
