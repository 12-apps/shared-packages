import MuiBox from '@mui/material/Box/index.js';
import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Link as RouterLink, MemoryRouter, Route, Routes, useHref, useLocation, useNavigate, useNavigationType, useParams } from 'react-router-dom';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';

import { BoxLink, type BoxLinkProps } from './index';
import { Button } from '../../form/Button/Button';
import type { NavigateFunction, NavigateTarget, NavigationBinding } from '../../navigation/Link/Link.base';
import { NavigationProvider } from '../../navigation/Link/navigation-context';

const ROUTER: NavigationBinding = { useNavigate, useLocation, useParams, useHref };

const AT = '/loja/x/orders/7?tab=open#top';

function Where() {
  const { pathname, search, hash, state } = useLocation();
  return <output data-testid="where">{`${useNavigationType()} ${pathname}${search}${hash} ${JSON.stringify(state)}`}</output>;
}

/** `node` inside a nested route of react-router's, under a base path. */
function inRouter(node: React.ReactNode, at = AT) {
  return render(
    <MemoryRouter basename="/loja" initialEntries={['/loja/before', at]}>
      <NavigationProvider binding={ROUTER}>
        <Where />
        <Routes>
          <Route path=":tenant">
            <Route path="orders">
              <Route index element={null} />
              <Route path=":id" element={node} />
              <Route path="*" element={node} />
            </Route>
          </Route>
          <Route path="*" element={null} />
        </Routes>
      </NavigationProvider>
    </MemoryRouter>,
  );
}

const where = (): string | null => screen.getByTestId('where').textContent;
const link = (): HTMLElement => screen.getByRole('link');
/** What an element is: its tag, its attributes but the generated class, and every computed style. */
const drawn = (node: React.ReactElement): object => {
  const { unmount } = inRouter(node);
  const el = link();
  const css = getComputedStyle(el);
  // `data-discover` is react-router's own mark, for its framework mode to prefetch by.
  const attributes = Array.from(el.attributes, ({ name, value }) => [name, value]).filter(([name]) => name !== 'class' && name !== 'data-discover');
  const result = {
    tag: el.tagName,
    attributes: Object.fromEntries(attributes),
    css: Object.fromEntries(Array.from(css, (name) => [name, css.getPropertyValue(name)])),
  };
  unmount();
  return result;
};
/** Every CSS rule written for an element's generated class, `:hover` among them, with the class name taken out. */
const rulesOf = (el: HTMLElement): string => {
  const name = Array.from(el.classList).find((each) => /^css-/.test(each)) ?? 'no generated class';
  return Array.from(document.styleSheets, (sheet) => Array.from(sheet.cssRules, (rule) => rule.cssText))
    .flat()
    .filter((rule) => rule.includes(name))
    .map((rule) => rule.replaceAll(name, 'x'))
    .join('\n');
};
/** Clicks the link, and says whether the browser was left to follow it. */
const follow = (init: MouseEventInit = {}, el: HTMLElement = link()): boolean => {
  const clicked = createEvent.click(el, { button: 0, ...init });
  const followed: boolean[] = [];
  const stay = (each: Event): void => {
    followed.push(!each.defaultPrevented);
    each.preventDefault();
  };
  document.addEventListener('click', stay);
  fireEvent(el, clicked);
  document.removeEventListener('click', stay);
  return followed.includes(true);
};

const TARGETS: (string | NavigateTarget)[] = [
  '/x/config', '/x/config?a=1#b', 'edit', '..', '.', '?tab=paid', '#end', '',
  { pathname: '/x/config' },
  { pathname: '/x/config', search: 'a=1', hash: 'b' },
  { pathname: 'edit', search: '?a=1' },
  { search: 'tab=paid' },
  { search: '?tab=paid', hash: '#end' },
  { hash: 'end' },
  { search: '' },
  { pathname: '' },
  { pathname: '', search: 'a=1' },
  {},
];

describe('the href of BoxLink (web), against react-router', () => {
  it.each(TARGETS.map((to) => [JSON.stringify(to), to] as const))('is the one its Link renders for %s', (_name, to) => {
    inRouter(
      <>
        <BoxLink to={to} data-testid="own" />
        <RouterLink to={to} data-testid="routers" />
      </>,
    );
    const href = screen.getByTestId('routers').getAttribute('href');
    expect(href).toMatch(/^\/loja\//);
    expect(screen.getByTestId('own')).toHaveAttribute('href', href);
  });

  it.each(TARGETS.map((to) => [JSON.stringify(to), to] as const))('its click goes where the Link goes, for %s', (_name, to) => {
    const goes = (node: React.ReactElement): string | null => {
      const { unmount } = inRouter(node);
      expect(follow()).toBe(false);
      const there = where();
      unmount();
      return there;
    };
    expect(goes(<BoxLink to={to} state={{ from: 'a' }}>Go</BoxLink>)).toBe(goes(<RouterLink to={to} state={{ from: 'a' }}>Go</RouterLink>));
  });
});

describe('the click of BoxLink (web)', () => {
  it('pushes the address, with the state', () => {
    inRouter(<BoxLink to="/x/config?a=1#b" state={{ from: 'board' }}>Go</BoxLink>);
    follow();
    expect(where()).toBe('PUSH /x/config?a=1#b {"from":"board"}');
  });

  it('replaces the entry when asked', () => {
    inRouter(<BoxLink to="/x/config" replace>Go</BoxLink>);
    follow();
    expect(where()).toBe('REPLACE /x/config null');
  });

  it.each([
    ['a string', '/x/orders/7?tab=open#top'],
    ['an object', { search: 'tab=open', hash: 'top' }],
  ] as const)('replaces the entry when it is the current address, as %s', (_name, to) => {
    inRouter(<BoxLink to={to}>Go</BoxLink>);
    follow();
    expect(where()).toBe('REPLACE /x/orders/7?tab=open#top null');
  });

  it('pushes the current address when told not to replace it, and one that differs by its hash', () => {
    const { unmount } = inRouter(<BoxLink to="/x/orders/7?tab=open#top" replace={false}>Go</BoxLink>);
    follow();
    expect(where()).toMatch(/^PUSH /);
    unmount();
    inRouter(<BoxLink to="/x/orders/7?tab=open#end">Go</BoxLink>);
    follow();
    expect(where()).toBe('PUSH /x/orders/7?tab=open#end null');
  });

  it.each([{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }])('leaves %o to the browser', (init) => {
    inRouter(<BoxLink to="/x/config">Go</BoxLink>);
    expect(follow(init)).toBe(true);
    expect(where()).toMatch(/^POP /);
  });

  it.each([['_blank', true], ['_top', true], ['_self', false]] as const)('with the target %s, is left to the browser: %s', (target, browsers) => {
    inRouter(<BoxLink to="/x/config" target={target}>Go</BoxLink>);
    expect(follow()).toBe(browsers);
    expect(where()).toMatch(browsers ? /^POP / : /^PUSH /);
  });

  it("runs the caller's onClick first, which may stop the move", () => {
    const onClick = vi.fn((event: React.MouseEvent) => event.preventDefault());
    inRouter(<BoxLink to="/x/config" onClick={onClick}>Go</BoxLink>);
    follow();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(where()).toMatch(/^POP /);
  });

  it.each(['https://other.example', 'javascript:alert(1)', '//other.example', { pathname: '//other.example' }])('is inert for %o', (to) => {
    const onClick = vi.fn();
    inRouter(<BoxLink to={to} onClick={onClick} data-testid="own">Go</BoxLink>);
    const own = screen.getByTestId('own');
    expect(own).not.toHaveAttribute('href');
    expect(follow({}, own)).toBe(false);
    expect(onClick).not.toHaveBeenCalled();
    expect(where()).toMatch(/^POP /);
  });
});

describe('BoxLink (web) under a host that binds no useHref', () => {
  const navigate = vi.fn();
  const BARE: NavigationBinding = {
    useNavigate: () => navigate as NavigateFunction,
    useLocation: () => ({ pathname: '/x/orders', search: '?tab=open', hash: '' }),
    useParams: () => ({}),
  };
  afterEach(() => navigate.mockClear());

  it.each([
    ['/x/config', '/x/config'],
    [{ search: 'a=1' }, '/x/orders?a=1'],
    [{ hash: 'end' }, '/x/orders#end'],
    [{ search: '' }, '/x/orders'],
    [{ pathname: '' }, '/x/orders'],
    [{ pathname: '', search: 'a=1' }, '/x/orders?a=1'],
  ] as const)('writes the address of %o on the current path', (to, href) => {
    render(<NavigationProvider binding={BARE}><BoxLink to={to}>Go</BoxLink></NavigationProvider>);
    expect(link()).toHaveAttribute('href', href);
  });

  it('still knows the current address', () => {
    render(<NavigationProvider binding={BARE}><BoxLink to={{ search: 'tab=open' }}>Go</BoxLink></NavigationProvider>);
    follow();
    expect(navigate).toHaveBeenCalledWith('?tab=open', { replace: true, state: undefined });
  });
});

describe('BoxLink (web) with an href', () => {
  it('is a plain anchor in the same tab, with no provider', () => {
    const onClick = vi.fn();
    render(<BoxLink href="/help" onClick={onClick}>Help</BoxLink>);
    expect(link().outerHTML).toMatch(/^<a class="[^"]*" href="\/help">Help<\/a>$/);
    expect(follow()).toBe(true);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is an anchor that goes nowhere without one, whose onClick still runs', () => {
    const onClick = vi.fn();
    render(<BoxLink href={undefined} onClick={onClick}>Help</BoxLink>);
    fireEvent.click(screen.getByText('Help'));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Help').tagName).toBe('A');
    expect(screen.getByText('Help')).not.toHaveAttribute('href');
  });
});

describe('BoxLink (web), the anchor', () => {
  it("throws the port's error for a `to` with no provider", () => {
    const silent = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<BoxLink to="/x">Go</BoxLink>)).toThrow(/@12-apps\/ui navigation: \w+ needs a <NavigationProvider/);
    silent.mockRestore();
  });

  it('forwards its ref and every attribute, and names no test id of its own', () => {
    const ref = React.createRef<HTMLAnchorElement>();
    inRouter(
      <BoxLink ref={ref} to="/x/config" id="l" className="mine" style={{ order: 2 }} title="Open" target="_blank" rel="noopener" aria-label="Order 7" aria-current="page" data-kind="card">
        Go
      </BoxLink>,
    );
    expect(ref.current).toBe(screen.getByRole('link', { name: 'Order 7', current: 'page' }));
    expect(ref.current).toHaveClass('mine');
    expect(ref.current).toHaveStyle({ order: '2' });
    for (const [name, value] of [['id', 'l'], ['title', 'Open'], ['target', '_blank'], ['rel', 'noopener'], ['data-kind', 'card']] as const) {
      expect(ref.current).toHaveAttribute(name, value);
    }
    expect(ref.current).not.toHaveAttribute('data-testid');
    for (const own of ['to', 'replace', 'state']) expect(ref.current).not.toHaveAttribute(own);
  });

  it("is the MUI Box form of react-router's Link: tag, attributes and styles", () => {
    const Mui = MuiBox as unknown as React.ComponentType<Record<string, unknown>>;
    for (const look of [{}, { sx: { display: 'flex', p: 2, color: 'primary.main', textDecoration: 'none' } }]) {
      const props = { to: { search: 'a=1' }, title: 'Open', 'aria-label': 'Order', ...look };
      expect(drawn(<BoxLink {...props}>Go</BoxLink>)).toEqual(drawn(<Mui component={RouterLink} {...props}>Go</Mui>));
    }
  });

  it('draws the underline asked for as the sx the screens wrote, under the caller\'s own sx', () => {
    const hover = { textDecoration: 'none', '&:hover': { textDecoration: 'underline' } };
    const said = { none: { textDecoration: 'none' }, hover, always: { textDecoration: 'underline' } } as const;
    const rules = (node: React.ReactElement): string => {
      const { unmount } = inRouter(node);
      try {
        return rulesOf(link());
      } finally {
        unmount();
      }
    };
    for (const underline of ['none', 'hover', 'always'] as const) {
      for (const address of [{ to: '/x/config' }, { href: '/x' }]) {
        expect(drawn(<BoxLink {...address} underline={underline}>Go</BoxLink>)).toEqual(drawn(<BoxLink {...address} sx={said[underline]}>Go</BoxLink>));
        expect(rules(<BoxLink {...address} underline={underline}>Go</BoxLink>)).toBe(rules(<BoxLink {...address} sx={said[underline]}>Go</BoxLink>));
      }
    }
    expect(rules(<BoxLink href="/x" underline="hover">Go</BoxLink>)).toMatch(/:hover[^}]*underline/);
    inRouter(<BoxLink to="/x/config" underline="always" sx={[{ p: 1 }, { textDecoration: 'none' }]}>Go</BoxLink>);
    expect(getComputedStyle(link()).textDecoration).toBe('none');
    expect(link()).not.toHaveAttribute('underline');
  });

  it("is a Button's component, as react-router's Link is", () => {
    expect(drawn(<Button component={BoxLink} to="/x/config">Go</Button>)).toEqual(drawn(<Button component={RouterLink} to="/x/config">Go</Button>));
    // `Button`'s own `underline` is the one it takes.
    expect(drawn(<Button component={BoxLink} to="/x/config" underline>Go</Button>)).toEqual(drawn(<Button component={RouterLink} to="/x/config" underline>Go</Button>));
    // `Button` types an `href` of its own, so its props cannot refuse the pair: `to` wins.
    const { unmount } = inRouter(<Button component={BoxLink} to="/x/config" href="/other">Go</Button>);
    expect(link()).toHaveAttribute('href', '/loja/x/config');
    unmount();
    inRouter(<Button component={BoxLink} to="/x/config" replace>Go</Button>);
    follow();
    expect(where()).toBe('REPLACE /x/config null');
  });

  it('types the shapes the screens write', () => {
    const nodes = [
      <BoxLink
        to="/x"
        ref={(el) => {
          expectTypeOf(el).toEqualTypeOf<HTMLAnchorElement | null>();
        }}
        onClick={(event) => {
          expectTypeOf(event).toEqualTypeOf<React.MouseEvent<HTMLAnchorElement, MouseEvent>>();
        }}
        onKeyDown={(event) => event.preventDefault()}
        sx={{ p: 1 }}
      />,
      <BoxLink href="/x" download onClick={(event) => event.currentTarget.href} />,
      <Button component={BoxLink} to={{ search: 'a=1' }} state={{ a: 1 }}>x</Button>,
      <Button component={BoxLink} href="/x" target="_blank">x</Button>,
      // @ts-expect-error a value `underline` does not have
      <BoxLink href="/x" underline={true} />,
      // @ts-expect-error `to` or `href`, never both
      <BoxLink to="/x" href="/x" />,
      // @ts-expect-error one of the two is needed
      <BoxLink />,
      // @ts-expect-error a plain anchor has no history state
      <BoxLink href="/x" state={{ a: 1 }} />,
      // @ts-expect-error a plain anchor replaces no entry
      <BoxLink href="/x" replace />,
      // @ts-expect-error the element is the component's own
      <BoxLink to="/x" component="div" />,
      // @ts-expect-error a part a target does not have
      <BoxLink to={{ path: '/x' }} />,
    ];
    expect(nodes).toHaveLength(11);
    const slot: React.ComponentType<BoxLinkProps> = BoxLink;
    expect(slot).toBe(BoxLink);
  });
});
