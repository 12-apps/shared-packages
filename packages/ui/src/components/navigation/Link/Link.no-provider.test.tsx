import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import * as React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { Link } from './Link';
import { useHref, useLocation, useNavigate, useParams } from './navigation-context';

/** Whether a click on `link` is still the browser's once every handler ran; jsdom follows no address, so it stops there. */
function browserFollows(link: HTMLElement, init?: MouseEventInit): boolean {
  const settle = vi.fn((event: MouseEvent) => {
    const follows = !event.defaultPrevented;
    event.preventDefault();
    return follows;
  });
  link.ownerDocument.addEventListener('click', settle, { once: true });
  fireEvent.click(link, init);
  return settle.mock.results[0]?.value === true;
}

/** A page outside an app: no router, so an anchor and the browser do all of it. */
describe('Link (web) with no NavigationProvider above it', () => {
  it.each([
    ['a path', '/entrar?de=home#topo', {}],
    ['an outside address', 'https://example.com/ajuda', { external: true }],
    ['a phone, as a button', 'tel:+5511999999999', { external: true, appearance: 'button' }],
  ] as const)('is an anchor on %s, and the browser follows a plain click', (_kind, to, props) => {
    const onClick = vi.fn();
    render(<Link to={to} onClick={onClick} {...props}>Ir</Link>);
    const link = screen.getByRole('link', { name: 'Ir' });
    expect(link.tagName).toBe('A');
    expect(link).toHaveAttribute('href', to);
    expect(browserFollows(link)).toBe(true);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each([{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { button: 1 }])('leaves the click %o to the browser', (init) => {
    render(<Link to="/entrar">Ir</Link>);
    expect(browserFollows(screen.getByRole('link'), init)).toBe(true);
  });

  it('lets onClick keep the click for itself', () => {
    render(<Link to="/entrar" onClick={(event) => event.preventDefault()}>Ir</Link>);
    expect(browserFollows(screen.getByRole('link'))).toBe(false);
  });

  it.each([
    ['a refused address', 'javascript:alert(1)', {}],
    ['a refused external address', 'javascript:alert(1)', { external: true }],
    ['a disabled link', '/entrar', { disabled: true }],
  ])('keeps %s inert', (_kind, to, props) => {
    const onClick = vi.fn();
    render(<Link to={to} onClick={onClick} dataTestId="off" {...props}>Ir</Link>);
    const link = screen.getByTestId('off');
    expect(link).not.toHaveAttribute('href');
    expect(browserFollows(link)).toBe(false);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders on a server', () => {
    expect(renderToString(<Link to="/entrar">Ir</Link>)).toContain('href="/entrar"');
  });

  it.each<[string, () => unknown]>([
    ['useNavigate', () => useNavigate()],
    ['useLocation', () => useLocation()],
    ['useParams', () => useParams()],
    ['useHref', () => useHref('/x')],
  ])('%s still names the missing provider', (name, hook) => {
    expect(() => renderHook(hook)).toThrow(new RegExp(`${name} needs a <NavigationProvider`));
  });
});
