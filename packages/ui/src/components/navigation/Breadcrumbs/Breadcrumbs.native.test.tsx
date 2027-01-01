import { fireEvent, render as mount, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { Linking, StyleSheet, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { barStyle, crumbHeight, crumbTextStyle, tapReach, type CrumbLook } from './Breadcrumbs.look.native';
import { crumbTarget } from './Breadcrumbs.move.native';
import { Breadcrumbs } from './Breadcrumbs.native';
import type { BreadcrumbItem, BreadcrumbsProps } from './Breadcrumbs.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { ELEVATION_SHADOWS } from '../../../tokens/ink.core';
import { createUiTheme } from '../../../tokens/theme';
import type { NavigationBinding } from '../Link/Link.base';
import { NavigationProvider } from '../Link/navigation-context';
import { pressWithMouse } from '../../../__tests__/press.native';

const copy = { showMore: 'Mostrar mais', moreItems: 'Mais itens' };
const theme = createUiTheme({ mode: 'light' });

const setWidth = (width: number): void => {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  fireEvent(window, new Event('resize'));
};

function router(overrides: Partial<NavigationBinding> = {}) {
  const navigate = vi.fn();
  const binding: NavigationBinding = {
    useNavigate: () => navigate,
    useLocation: () => ({ pathname: '/', search: '', hash: '' }),
    useParams: () => ({}),
    useHref: (to) => `/base${to}`,
    ...overrides,
  };
  return { navigate, binding };
}

function trail(props: Partial<BreadcrumbsProps> & { items: BreadcrumbItem[] }, binding?: NavigationBinding) {
  const bar = <Breadcrumbs copy={copy} {...props} />;
  return mount(
    <UiProvider theme={theme}>
      {binding ? <NavigationProvider binding={binding}>{bar}</NavigationProvider> : bar}
    </UiProvider>,
  );
}

const plain = (count: number): BreadcrumbItem[] => Array.from({ length: count }, (_, i) => ({ label: `N${i}`, onClick: () => undefined }));
const labels = (): (string | null)[] => screen.getAllByRole('listitem').map((el) => el.textContent);

beforeEach(() => setWidth(1024));
afterEach(() => vi.restoreAllMocks());

describe('Breadcrumbs (native)', () => {
  it('is a labelled navigation holding a list, with the last crumb current and not a link', () => {
    trail({ items: plain(3) });
    const nav = screen.getByRole('navigation', { name: 'breadcrumb navigation' });
    expect(nav).toHaveAttribute('data-testid', 'breadcrumbs');
    expect(within(nav).getByRole('list')).toBeTruthy();
    expect(labels()).toEqual(['N0', 'N1', 'N2']);
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(screen.getByTestId('breadcrumbs-item-2')).toHaveAttribute('aria-current', 'page');
  });

  it('draws a crumb that goes nowhere as text, and keeps it dead in the menu', async () => {
    const items = [{ label: 'Loja' }, { label: 'Um' }, { label: 'Dois', onClick: vi.fn() }, { label: 'Fim' }];
    const whole = trail({ items });
    expect(screen.getAllByRole('link').map((link) => link.textContent)).toEqual(['Dois']);
    expect(screen.getByTestId('breadcrumbs-link-0')).toHaveTextContent('Loja');
    whole.unmount();
    trail({ items, maxItems: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar mais' }));
    const off = (await screen.findAllByRole('menuitem')).map((row) => row.getAttribute('aria-disabled') === 'true');
    expect(off).toEqual([true, false]);
  });

  it.each(['default', 'glass', 'elevated', 'outlined'] as const)('keeps the quiet word of a crumb under a finger (%s)', (variant) => {
    for (const mode of ['light', 'dark'] as const) {
      const own = createUiTheme({ mode });
      const look: CrumbLook = { theme: own, size: 'md', variant, narrow: false };
      expect(crumbTextStyle(look, false, { pressed: true, focused: false }).color).toBe(own.palette.text.secondary);
    }
  });

  it('spells every id from the trail, and an item keeps its own', () => {
    trail({ dataTestId: 't', items: [{ label: 'A' }, { label: 'B', dataTestId: 'own' }, { label: 'C' }] });
    for (const id of ['t', 't-link-0', 'own', 't-item-2']) expect(screen.getByTestId(id)).toBeTruthy();
    expect(screen.queryAllByTestId('t-link-1')).toHaveLength(0);
  });

  it('treats an explicitly undefined prop as absent', () => {
    trail({ items: plain(4), maxItems: undefined, variant: undefined });
    expect(labels()).toHaveLength(4);
  });

  describe('moving', () => {
    it('runs onClick, then moves through the bound navigator, at the bound address', () => {
      const { navigate, binding } = router();
      const onClick = vi.fn();
      trail({ items: [{ label: 'Loja', href: '/loja', onClick }, { label: 'Fim' }] }, binding);
      const link = screen.getByRole('link', { name: 'Loja' });
      expect(link).toHaveAttribute('href', '/base/loja');
      fireEvent.click(link);
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledWith('/loja');
    });

    it('stays when the handler prevents the default', () => {
      const { navigate, binding } = router();
      trail({ items: [{ label: 'Loja', href: '/loja', onClick: (e) => e.preventDefault() }, { label: 'Fim' }] }, binding);
      fireEvent.click(screen.getByRole('link', { name: 'Loja' }));
      expect(navigate).not.toHaveBeenCalled();
    });

    it('leaves a modified click to the browser', () => {
      const { navigate, binding } = router();
      trail({ items: [{ label: 'Loja', href: '/loja' }, { label: 'Fim' }] }, binding);
      const notCancelled = fireEvent.click(screen.getByRole('link', { name: 'Loja' }), { ctrlKey: true });
      expect(notCancelled).toBe(true);
      expect(navigate).not.toHaveBeenCalled();
    });

    it('hands an outside address to the host opener, or to the OS when it binds none', () => {
      const items = [{ label: 'Site', href: 'https://site.example/a' }, { label: 'Fim' }];
      const openExternal = vi.fn();
      const { navigate, binding } = router({ openExternal });
      const first = trail({ items }, binding);
      expect(screen.getByRole('link', { name: 'Site' })).toHaveAttribute('href', 'https://site.example/a');
      fireEvent.click(screen.getByRole('link', { name: 'Site' }));
      expect(openExternal).toHaveBeenCalledWith('https://site.example/a');
      first.unmount();
      const openURL = vi.spyOn(Linking, 'openURL').mockRejectedValue(new Error('refused'));
      trail({ items }, router().binding);
      fireEvent.click(screen.getByRole('link', { name: 'Site' }));
      expect(openURL).toHaveBeenCalledWith('https://site.example/a');
      expect(navigate).not.toHaveBeenCalled();
    });

    it('needs a provider for an href, and none for a trail that moves by onClick', () => {
      const onClick = vi.fn();
      trail({ items: [{ label: 'A', onClick }, { label: 'B', href: '#' }, { label: 'C' }] });
      fireEvent.click(screen.getByRole('link', { name: 'A' }));
      expect(onClick).toHaveBeenCalledTimes(1);
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      expect(() => trail({ items: [{ label: 'X', href: '/x' }, { label: 'Y' }] })).toThrow(/NavigationProvider/);
    });

    it('reads no target from a placeholder or from a script address', () => {
      expect([undefined, '', '#', 'javascript:alert(1)'].map(crumbTarget)).toEqual([undefined, undefined, undefined, undefined]);
      expect(crumbTarget('/a?b=1')).toEqual({ to: '/a?b=1', external: false });
      expect(crumbTarget('mailto:a@site.example')).toEqual({ to: 'mailto:a@site.example', external: true });
    });
  });

  describe('collapsing', () => {
    const openMenu = async (): Promise<HTMLElement> => {
      const trigger = screen.getByRole('button', { name: 'Mostrar mais' });
      expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(trigger);
      await waitFor(() => expect(screen.getByTestId('t-collapsed-menu-items')).toBeTruthy());
      return trigger;
    };

    it('hides the middle behind a menu, one separator after its trigger', async () => {
      trail({ dataTestId: 't', items: plain(8), maxItems: 5, separator: <Text testID="sep">›</Text> });
      expect(screen.getAllByRole('listitem').map((el) => el.textContent)).toEqual([
        'N0',
        '',
        'N5',
        'N6',
        'N7',
      ]);
      expect(screen.getAllByTestId('sep')).toHaveLength(4);
      const trigger = await openMenu();
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getAllByRole('menuitem').map((el) => el.textContent)).toEqual(['N1', 'N2', 'N3', 'N4']);
      pressWithMouse(screen.getByTestId('t-collapsed-menu-items-backdrop'));
      await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    it.each([1, 2, 3])('keeps the current page on the line with maxItems %i', async (maxItems) => {
      trail({ dataTestId: 't', items: plain(5), maxItems });
      expect(screen.getAllByRole('listitem').map((el) => el.textContent)).toEqual(['N0', '', 'N4']);
      expect(screen.getByText('N4').closest('[aria-current="page"]')).not.toBeNull();
      await openMenu();
      expect(screen.getAllByRole('menuitem').map((el) => el.textContent)).toEqual(['N1', 'N2', 'N3']);
    });

    it('moves from a hidden crumb, and its handler can keep it', async () => {
      const { navigate, binding } = router();
      const kept = vi.fn((e: { preventDefault(): void }) => e.preventDefault());
      const items = plain(6);
      items[1] = { label: 'Um', href: '/um' };
      items[2] = { label: 'Dois', href: '/dois', onClick: kept };
      trail({ dataTestId: 't', items, maxItems: 4 }, binding);
      await openMenu();
      fireEvent.click(screen.getByTestId('t-collapsed-item-0'));
      expect(navigate).toHaveBeenCalledWith('/um');
      await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
      await openMenu();
      fireEvent.click(screen.getByTestId('t-collapsed-item-1'));
      expect(kept).toHaveBeenCalledTimes(1);
      expect(navigate).toHaveBeenCalledTimes(1);
    });

    it('replaces the middle with a labelled ellipsis', () => {
      trail({ dataTestId: 't', items: plain(8), maxItems: 4, collapseBehavior: 'ellipsis' });
      expect(labels()).toEqual(['N0', 'N1', '...', 'N6', 'N7']);
      expect(screen.getByTestId('t-ellipsis')).toHaveAttribute('aria-label', 'Mais itens');
      expect(screen.queryAllByRole('button')).toHaveLength(0);
    });

    it.each(
      [0, 1, 2].flatMap((max) => [3, 5, 12].flatMap((count) => (['maxItems', 'mobileMaxItems'] as const).map((prop) => [prop, max, count] as const))),
    )('ellipsis, %s %i, %i crumbs: the first, "..." and the current page', (prop, max, count) => {
      setWidth(prop === 'maxItems' ? 1024 : 390);
      trail({ items: plain(count), collapseBehavior: 'ellipsis', [prop]: max });
      expect(labels()).toEqual(['N0', '...', `N${count - 1}`]);
      expect(screen.getByText(`N${count - 1}`).closest('[aria-current="page"]')).not.toBeNull();
    });

    it('counts by mobileMaxItems below the sm breakpoint', async () => {
      setWidth(390);
      trail({ items: plain(4), mobileMaxItems: 3 });
      expect(screen.getByRole('button', { name: 'Mostrar mais' })).toBeTruthy();
      setWidth(1024);
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Mostrar mais' })).toBeNull());
      expect(labels()).toHaveLength(4);
    });
  });

  it('draws the house on the first crumb only, unless told not to or given an icon', () => {
    const icons = (place = 0): number => screen.getByTestId(`breadcrumbs-link-${place}`).querySelectorAll('svg').length;
    const first = trail({ items: plain(3) });
    expect(icons()).toBe(1);
    expect(icons(1)).toBe(0);
    first.unmount();
    const second = trail({ items: plain(3), showHomeIcon: false });
    expect(icons()).toBe(0);
    second.unmount();
    trail({ items: [{ label: 'A', icon: '★' }, { label: 'B' }] });
    expect(icons()).toBe(0);
    expect(screen.getByText('★')).toBeTruthy();
  });

  it.each([
    ['slash', '/'],
    ['dot', '•'],
    ['pipe', '|'],
  ] as const)('draws the %s separator between crumbs', (separatorType, mark) => {
    trail({ items: plain(4), separatorType });
    expect(screen.getAllByText(mark)).toHaveLength(3);
  });

  it.each(['default', 'arrow', 'chevron'] as const)('draws the %s separator as a glyph', (separatorType) => {
    trail({ items: plain(4), separatorType, showHomeIcon: false });
    expect(screen.getByRole('list').querySelectorAll('svg')).toHaveLength(3);
  });

  describe('look', () => {
    const look = (over: Partial<CrumbLook> = {}): CrumbLook => ({ theme, size: 'md', variant: 'default', narrow: false, ...over });

    it('sizes the text by step, smaller below sm', () => {
      const px = (size: CrumbLook['size'], narrow: boolean) => crumbTextStyle(look({ size, narrow }), false).fontSize;
      expect((['sm', 'md', 'lg'] as const).map((size) => px(size, false))).toEqual([14, 16, 18]);
      expect((['sm', 'md', 'lg'] as const).map((size) => px(size, true))).toEqual([12, 14, 16]);
    });

    it('gives each variant its surface', () => {
      expect(barStyle(look({ variant: 'elevated' }), 4).boxShadow).toBe(ELEVATION_SHADOWS[4]);
      expect(barStyle(look({ variant: 'elevated' }), 0).boxShadow).toBeUndefined();
      expect(barStyle(look({ variant: 'outlined' }), 1)).toMatchObject({ borderWidth: 1, borderColor: theme.palette.divider });
      expect(barStyle(look({ variant: 'glass' }), 2).boxShadow).toContain('0px 8px 16px');
      expect(barStyle(look(), 1)).not.toHaveProperty('borderWidth');
    });

    it('reaches a 40px target round a crumb', () => {
      for (const size of ['sm', 'md', 'lg'] as const) {
        const height = crumbHeight(look({ size, narrow: true }));
        expect(height + 2 * tapReach(height)).toBeGreaterThanOrEqual(40);
      }
    });

    it('rings a focused crumb and clears it on blur', async () => {
      trail({ items: plain(2) });
      const link = screen.getByRole('link', { name: 'N0' });
      vi.spyOn(link, 'matches').mockReturnValue(true);
      fireEvent.focusIn(link);
      await waitFor(() => expect(getComputedStyle(link).outlineWidth).toBe('2px'));
      fireEvent.focusOut(link);
      await waitFor(() => expect(getComputedStyle(link).outlineWidth).toBe('0px'));
    });

    it('takes the caller style and a ref', () => {
      const ref = React.createRef<never>();
      mount(
        <UiProvider theme={theme}>
          <Breadcrumbs ref={ref} copy={copy} items={plain(2)} style={StyleSheet.create({ a: { marginTop: 7 } }).a} testID="own" />
        </UiProvider>,
      );
      expect(ref.current).toBe(screen.getByTestId('own'));
      expect(getComputedStyle(screen.getByTestId('own')).marginTop).toBe('7px');
    });
  });
});
