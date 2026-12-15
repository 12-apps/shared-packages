import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Link } from './Link';
import type { LinkPort } from './Link.base';
import { browserOpen, useOpenLink } from './Link.open';
import { isOpenable } from './Link.safe';
import { LinkPortProvider } from './Link.port';

/**
 * Renders `node` under a parent that reads, after the link's own handler,
 * whether the link took the click over, and then stops jsdom's navigation,
 * which it does not implement.
 */
function Verdict({ children, onVerdict }: { children: React.ReactNode; onVerdict: (taken: boolean) => void }) {
  return (
    <div
      onClick={(event) => {
        onVerdict(event.defaultPrevented);
        event.preventDefault();
      }}
    >
      {children}
    </div>
  );
}

function withPort(port: LinkPort | null, node: React.ReactNode) {
  const verdicts: boolean[] = [];
  const tree = <Verdict onVerdict={(taken) => verdicts.push(taken)}>{node}</Verdict>;
  const view = render(port === null ? tree : <LinkPortProvider port={port}>{tree}</LinkPortProvider>);
  return { ...view, verdicts };
}

describe('Link (web)', () => {
  it('is a real anchor at the host href, and a plain click goes through the host router', () => {
    const navigate = vi.fn();
    const { verdicts } = withPort({ navigate, href: (to) => `/app${to}` }, <Link to="/settings" replace dataTestId="go">Open settings</Link>);
    const anchor = screen.getByTestId('go');
    expect(anchor.tagName).toBe('A');
    expect(anchor).toHaveAttribute('href', '/app/settings');
    fireEvent.click(anchor);
    expect(verdicts).toEqual([true]);
    expect(navigate).toHaveBeenCalledWith('/settings', { replace: true });
  });

  it('leaves a modified click to the browser', () => {
    const navigate = vi.fn();
    const { verdicts } = withPort({ navigate }, <Link to="/x" dataTestId="go">x</Link>);
    fireEvent.click(screen.getByTestId('go'), { ctrlKey: true });
    expect(verdicts).toEqual([false]);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('opens an outside address in a new tab, or through the host opener when there is one', () => {
    const { unmount } = withPort(null, <Link to="https://example.com" external dataTestId="out">fora</Link>);
    expect(screen.getByTestId('out')).toHaveAttribute('target', '_blank');
    expect(screen.getByTestId('out')).toHaveAttribute('rel', 'noopener noreferrer');
    unmount();
    const openExternal = vi.fn();
    const navigate = vi.fn();
    const { verdicts } = withPort({ navigate, openExternal }, <Link to="https://example.com" external dataTestId="out">fora</Link>);
    fireEvent.click(screen.getByTestId('out'));
    expect(verdicts).toEqual([true]);
    expect(openExternal).toHaveBeenCalledWith('https://example.com');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('is a plain address with no host router', () => {
    const { verdicts } = withPort(null, <Link to="/x" dataTestId="go">x</Link>);
    expect(screen.getByTestId('go')).toHaveAttribute('href', '/x');
    fireEvent.click(screen.getByTestId('go'));
    expect(verdicts).toEqual([false]);
  });

  it('useOpenLink sends a control that is not a link the same way', () => {
    const navigate = vi.fn();
    const openExternal = vi.fn();
    function Opener() {
      const open = useOpenLink();
      return (
        <>
          <button type="button" onClick={() => open('/orders')}>in</button>
          <button type="button" onClick={() => open('https://example.com', { external: true })}>out</button>
        </>
      );
    }
    withPort({ navigate, openExternal }, <Opener />);
    fireEvent.click(screen.getByText('in'));
    fireEvent.click(screen.getByText('out'));
    expect(navigate).toHaveBeenCalledWith('/orders', { replace: false });
    expect(openExternal).toHaveBeenCalledWith('https://example.com');
  });

  it('keeps noopener noreferrer on an external link whatever rel the caller adds', () => {
    withPort(null, <Link to="https://example.com" external rel="nofollow noopener" dataTestId="out">fora</Link>);
    expect(screen.getByTestId('out')).toHaveAttribute('rel', 'noopener noreferrer nofollow');
  });

  it('renders a refused scheme inert: no href, and a click opens nothing, with or without a router', () => {
    const navigate = vi.fn();
    const openExternal = vi.fn();
    const { verdicts } = withPort(
      { navigate, openExternal },
      <>
        <Link to="javascript:alert(1)" dataTestId="in">in</Link>
        <Link to={'java\tscript:alert(1)'} external dataTestId="out">out</Link>
      </>,
    );
    expect(screen.getByTestId('in')).not.toHaveAttribute('href');
    expect(screen.getByTestId('out')).not.toHaveAttribute('href');
    fireEvent.click(screen.getByTestId('in'));
    fireEvent.click(screen.getByTestId('out'));
    expect(verdicts).toEqual([true, true]);
    expect(navigate).not.toHaveBeenCalled();
    expect(openExternal).not.toHaveBeenCalled();
  });

  it('useOpenLink opens nothing for a refused scheme, with a router or without one', () => {
    const navigate = vi.fn();
    const openExternal = vi.fn();
    const load = vi.spyOn(browserOpen, 'load').mockImplementation(() => undefined);
    const tab = vi.spyOn(browserOpen, 'tab').mockImplementation(() => undefined);
    function Opener() {
      const open = useOpenLink();
      return (
        <>
          <button type="button" onClick={() => open('javascript:alert(1)')}>in</button>
          <button type="button" onClick={() => open('data:text/html,x', { external: true })}>out</button>
        </>
      );
    }
    const { unmount } = withPort({ navigate, openExternal }, <Opener />);
    fireEvent.click(screen.getByText('in'));
    fireEvent.click(screen.getByText('out'));
    unmount();
    withPort(null, <Opener />);
    fireEvent.click(screen.getByText('in'));
    fireEvent.click(screen.getByText('out'));
    expect(navigate).not.toHaveBeenCalled();
    expect(openExternal).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
    expect(tab).not.toHaveBeenCalled();
    load.mockRestore();
    tab.mockRestore();
  });
});

describe('a host port whose methods read this', () => {
  class HostRouter {
    readonly opened: string[] = [];
    readonly went: string[] = [];
    navigate(to: string) {
      this.went.push(to);
    }
    openExternal(url: string) {
      this.opened.push(url);
    }
  }

  it('is called on the port by both the Link and useOpenLink', () => {
    const host = new HostRouter();
    function Opener() {
      const open = useOpenLink();
      return <button type="button" onClick={() => open('https://example.com/b', { external: true })}>out</button>;
    }
    withPort(
      host,
      <>
        <Link to="https://example.com/a" external dataTestId="out">a</Link>
        <Link to="/orders" dataTestId="in">in</Link>
        <Opener />
      </>,
    );
    fireEvent.click(screen.getByTestId('out'));
    fireEvent.click(screen.getByTestId('in'));
    fireEvent.click(screen.getByText('out'));
    expect(host.opened).toEqual(['https://example.com/a', 'https://example.com/b']);
    expect(host.went).toEqual(['/orders']);
  });
});

describe('useOpenLink with no host router', () => {
  it('loads the page for a path and opens a tab for an outside address', () => {
    const load = vi.spyOn(browserOpen, 'load').mockImplementation(() => undefined);
    const tab = vi.spyOn(browserOpen, 'tab').mockImplementation(() => undefined);
    function Opener() {
      const open = useOpenLink();
      return (
        <>
          <button type="button" onClick={() => open('/orders', { replace: true })}>in</button>
          <button type="button" onClick={() => open('https://example.com', { external: true })}>out</button>
        </>
      );
    }
    render(<Opener />);
    fireEvent.click(screen.getByText('in'));
    fireEvent.click(screen.getByText('out'));
    expect(load).toHaveBeenCalledWith('/orders', true);
    expect(tab).toHaveBeenCalledWith('https://example.com');
    load.mockRestore();
    tab.mockRestore();
  });
});

describe('a path that leaves the site', () => {
  it('is refused in-app (no href, nothing opens) and allowed only as an external address', () => {
    const navigate = vi.fn();
    const { verdicts } = withPort(
      { navigate },
      <>
        <Link to="//evil.example" dataTestId="a">a</Link>
        <Link to={'/\\evil.example'} dataTestId="b">b</Link>
        <Link to={'\\\\evil.example'} dataTestId="c">c</Link>
      </>,
    );
    for (const id of ['a', 'b', 'c']) {
      expect(screen.getByTestId(id)).not.toHaveAttribute('href');
      fireEvent.click(screen.getByTestId(id));
    }
    expect(verdicts).toEqual([true, true, true]);
    expect(navigate).not.toHaveBeenCalled();
    for (const to of ['//evil.example', '/\\evil.example', '\\\\evil.example', ' //evil.example', '/\t/evil.example']) {
      expect(isOpenable(to)).toBe(false);
    }
    expect(isOpenable('//cdn.example/file', { external: true })).toBe(true);
    expect(isOpenable('/orders/1')).toBe(true);
  });
});

describe('isOpenable', () => {
  it('opens a relative path and http, https, mailto and tel; refuses every other scheme', () => {
    for (const to of ['/orders', 'orders/1', '#top', '?q=1', 'https://example.com', 'HTTP://example.com', 'mailto:a@b.c', 'tel:+5511']) {
      expect(isOpenable(to)).toBe(true);
    }
    for (const to of ['javascript:alert(1)', ' JavaScript:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', 'file:///etc/passwd', 'vbscript:x', 'myapp://x']) {
      expect(isOpenable(to)).toBe(false);
    }
  });
});
