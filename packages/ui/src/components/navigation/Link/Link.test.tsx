import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Link } from './Link';
import type { LinkPort } from './Link.base';
import { useOpenLink } from './Link.open';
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
    const { verdicts } = withPort({ navigate, href: (to) => `/app${to}` }, <Link to="/config/caixa" replace dataTestId="go">Ligar</Link>);
    const anchor = screen.getByTestId('go');
    expect(anchor.tagName).toBe('A');
    expect(anchor).toHaveAttribute('href', '/app/config/caixa');
    fireEvent.click(anchor);
    expect(verdicts).toEqual([true]);
    expect(navigate).toHaveBeenCalledWith('/config/caixa', { replace: true });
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
          <button type="button" onClick={() => open('/caixa')}>in</button>
          <button type="button" onClick={() => open('https://example.com', { external: true })}>out</button>
        </>
      );
    }
    withPort({ navigate, openExternal }, <Opener />);
    fireEvent.click(screen.getByText('in'));
    fireEvent.click(screen.getByText('out'));
    expect(navigate).toHaveBeenCalledWith('/caixa', { replace: false });
    expect(openExternal).toHaveBeenCalledWith('https://example.com');
  });
});
