/**
 * Each prop and each style of the native `Breadcrumbs` reaches what is drawn.
 * `Pressable` is recorded because react-native-web drops `hitSlop`.
 */
import { createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import { crumbHeight, tapReach, type CrumbLook } from './Breadcrumbs.look.native';
import { CRUMB_PRESSED_ALPHA, CRUMB_TAP_FLOOR_PX, SEPARATOR_ALPHA } from './Breadcrumbs.metrics';
import { Breadcrumbs } from './Breadcrumbs.native';
import type { BreadcrumbItem, BreadcrumbsProps } from './Breadcrumbs.types.native';
import { iconSize } from '../../../icons/Icon.types';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { NavigationProvider } from '../Link/navigation-context';

const pressables: Array<Record<string, unknown>> = [];
const recorded = (testID: string) => pressables.filter((props) => props.testID === testID).at(-1);

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, Record<string, unknown>>(function Pressable(props, ref) {
    pressables.push(props);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
  });
  return { ...actual, Pressable };
});

const theme = createUiTheme({ mode: 'light' });
const { spacing } = createUiTheme({ mode: 'light' });
const navigate = vi.fn();
const binding = {
  useNavigate: () => navigate,
  useLocation: () => ({ pathname: '/', search: '', hash: '' }),
  useParams: () => ({}),
};

const setWidth = (width: number): void => {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  fireEvent(window, new Event('resize'));
};

const onClick = (): void => undefined;
const three: BreadcrumbItem[] = [{ label: 'A', onClick }, { label: 'B', onClick }, { label: 'C' }];

const trail = (props: Partial<BreadcrumbsProps> = {}) =>
  render(
    <UiProvider theme={theme}>
      <NavigationProvider binding={binding}>
        <Breadcrumbs copy={{ showMore: 'Mostrar mais', moreItems: 'Mais itens' }} dataTestId="t" items={three} {...props} />
      </NavigationProvider>
    </UiProvider>,
  );

/** A colour as the DOM spells it, so a token compares with a computed style. */
const css = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};
const styleOf = (el: Element): CSSStyleDeclaration => getComputedStyle(el);
const marks = (): HTMLElement[] => screen.getAllByText('/');

beforeEach(() => {
  setWidth(1024);
  pressables.length = 0;
  navigate.mockClear();
});
afterEach(() => vi.restoreAllMocks());

describe('Breadcrumbs wires (native)', () => {
  it('leaves the web tooltip out of its types', () => {
    expectTypeOf<BreadcrumbItem>().not.toHaveProperty('tooltip');
  });

  it('names a crumb by its own ariaLabel, else by its label', () => {
    trail({ items: [{ label: 'A', ariaLabel: 'Ir para A', onClick }, { label: 'B', onClick }, { label: 'C' }] });
    expect(screen.getAllByRole('link').map((el) => el.getAttribute('aria-label'))).toEqual(['Ir para A', 'B']);
  });

  it('draws an active crumb as current wherever it stands', () => {
    trail({ items: [{ label: 'A', onClick }, { label: 'B', active: true }, { label: 'C' }] });
    expect(screen.getByTestId('t-item-1')).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('cancels the browser move of the click it answers itself', () => {
    trail({ items: [{ label: 'A', href: '/a' }, { label: 'B' }] });
    const link = screen.getByRole('link', { name: 'A' });
    const click = createEvent.click(link);
    fireEvent(link, click);
    expect(navigate).toHaveBeenCalledWith('/a');
    expect(click.defaultPrevented).toBe(true);
  });

  it('reaches 40px through the press area of a crumb and of the menu button', () => {
    setWidth(390);
    trail({ items: [...three, { label: 'D' }], mobileMaxItems: 3 });
    const slopOf = (testID: string): unknown => recorded(testID)?.hitSlop;
    const look: CrumbLook = { theme, size: 'md', variant: 'default', narrow: true };
    const y = tapReach(crumbHeight(look));
    const x = tapReach(iconSize('md') + 2 * spacing(0.5));
    expect(crumbHeight(look)).toBeLessThan(CRUMB_TAP_FLOOR_PX);
    expect(slopOf('t-link-0')).toEqual({ top: y, bottom: y });
    expect(slopOf('t-collapsed-menu')).toEqual({ top: y, bottom: y, left: x, right: x });
  });

  it('inks the separator by color', () => {
    const neutral = trail({ separatorType: 'slash' });
    expect(styleOf(marks()[0]!).color).toBe(css(theme.palette.text.secondary));
    neutral.unmount();
    trail({ separatorType: 'slash', color: 'primary' });
    expect(styleOf(marks()[0]!).color).toBe(css(theme.palette.primary.main));
  });

  it('hides a separator from a screen reader, faded and spaced', () => {
    trail({ separatorType: 'slash' });
    for (const mark of marks()) {
      const box = mark.parentElement!;
      expect(box).toHaveAttribute('aria-hidden', 'true');
      expect(Number(styleOf(box).opacity)).toBeCloseTo(SEPARATOR_ALPHA ** 2);
      expect(styleOf(box).marginLeft).toBe(`${spacing(1)}px`);
    }
  });

  it('raises the bar by elevation', () => {
    const shadowAt = (elevation: BreadcrumbsProps['elevation']): string => {
      const { unmount } = trail({ variant: 'elevated', elevation });
      const { boxShadow } = styleOf(screen.getByTestId('t'));
      unmount();
      return boxShadow;
    };
    const [low, high] = [shadowAt(1), shadowAt(5)];
    expect(low).not.toBe('');
    expect(high).not.toBe(low);
  });

  it('inks a link and the ellipsis in secondary, and the current crumb in primary at weight 600', () => {
    trail({ items: [...three, { label: 'D' }, { label: 'E' }], maxItems: 4, collapseBehavior: 'ellipsis' });
    expect(styleOf(screen.getByText('A')).color).toBe(css(theme.palette.text.secondary));
    expect(styleOf(screen.getByTestId('t-ellipsis')).color).toBe(css(theme.palette.text.secondary));
    expect(styleOf(screen.getByText('E')).color).toBe(css(theme.palette.primary.main));
    const weightOf = (label: string): string => screen.getByText(label).style.fontWeight;
    expect([weightOf('A'), weightOf('E')]).toEqual(['400', '600']);
  });

  it('washes the current crumb on glass only', () => {
    const glass = trail({ variant: 'glass' });
    expect(styleOf(screen.getByTestId('t-item-2')).borderTopWidth).toBe('1px');
    glass.unmount();
    trail();
    expect(styleOf(screen.getByTestId('t-item-2')).borderTopWidth).not.toBe('1px');
  });

  it('keeps the trail on one line, and lets it wrap below sm', async () => {
    trail();
    const list = screen.getByRole('list');
    expect(styleOf(list).flexDirection).toBe('row');
    expect(styleOf(list).flexWrap).not.toBe('wrap');
    setWidth(390);
    await waitFor(() => expect(styleOf(list).flexWrap).toBe('wrap'));
  });

  it('washes a crumb and the menu button while they are pressed', () => {
    trail({ items: [...three, { label: 'D' }], maxItems: 3 });
    for (const id of ['t-link-0', 't-collapsed-menu']) {
      const style = recorded(id)?.style as (state: { pressed: boolean }) => StyleProp<ViewStyle>;
      expect(StyleSheet.flatten(style({ pressed: false })).backgroundColor).toBeUndefined();
      expect(StyleSheet.flatten(style({ pressed: true })).backgroundColor).toBe(
        alpha(theme.palette.primary.main, CRUMB_PRESSED_ALPHA),
      );
    }
  });
});
