/**
 * `variant="side-panel"` PICKS ITS OWN SHAPE BY WIDTH (FUT-6980, ADR 0369).
 *
 * From the theme's `md` (900px) it is the `drawer` panel: anchored right, full
 * height, 400px at `size="xs"`. Below it, an edge-to-edge bottom sheet with
 * rounded top corners and a grip. Either way the paper is the
 * `role="dialog"` that focus lands in, it opens above a held sheet, and its
 * header closes it with the caller's label.
 *
 * jsdom has no layout and no media queries, so `matchMedia` is stubbed to
 * answer `min-width`/`max-width` queries for a given window width, which is
 * what MUI's `useMediaQuery` asks.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Sheet } from '../../../data-display/Sheet';
import { Dialog, DialogContent } from '../index';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Answer every `(min-width: Npx)` / `(max-width: Npx)` query as a window `width` px wide would. */
function stubWindowWidth(width: number): void {
  const matches = (query: string): boolean => {
    const min = /min-width:\s*([\d.]+)px/.exec(query);
    const max = /max-width:\s*([\d.]+)px/.exec(query);
    return (!min || width >= Number(min[1])) && (!max || width <= Number(max[1]));
  };
  vi.stubGlobal(
    'matchMedia',
    (query: string): MediaQueryList =>
      ({
        matches: matches(query),
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
}

const paperOf = (): HTMLElement => {
  const paper = document.querySelector<HTMLElement>('.MuiDrawer-paper');
  if (!paper) throw new Error('no drawer paper rendered');
  return paper;
};

/** All CSS emotion has injected, as one string (it writes through the CSSOM in speedy mode). */
function injectedCss(): string {
  return Array.from(document.querySelectorAll('style'))
    .map((tag) => `${tag.textContent ?? ''}${Array.from(tag.sheet?.cssRules ?? []).map((rule) => rule.cssText).join('')}`)
    .join('')
    .replace(/\s+/g, ' ')
    .replace(/: /g, ':');
}

const gripOf = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-dialog-grip]');

/** Opened from closed, as a caller does: the drawer's Slide only fires `onEntered` then. */
function Opener({ onClose = () => undefined }: { onClose?: () => void }): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        open
      </button>
      <Dialog
        open={open}
        variant="side-panel"
        size="xs"
        title="Entregador"
        closeLabel="Fechar painel"
        onClose={() => {
          onClose();
          setOpen(false);
        }}
        transitionDuration={0}
        dataTestId="panel"
      >
        <DialogContent>
          <button type="button">Chamar</button>
        </DialogContent>
      </Dialog>
    </>
  );
}

describe('Dialog variant="side-panel" at 1280px', () => {
  it('is the right-hand panel: anchored right, 400px wide, full height, no grip', () => {
    stubWindowWidth(1280);
    render(<Opener />);
    fireEvent.click(screen.getByText('open'));

    const paper = paperOf();
    expect(paper).toHaveClass('MuiDrawer-paperAnchorRight');
    const style = getComputedStyle(paper);
    expect(style.width).toBe('25rem');
    expect(style.maxWidth).toBe('100%');
    expect(style.height).toMatch(/100d?vh/);
    expect(gripOf()).toBeNull();
  });

  it('is a modal dialog named by its title, and focus lands inside it', async () => {
    stubWindowWidth(1280);
    render(<Opener />);
    fireEvent.click(screen.getByText('open'));

    const dialog = screen.getByRole('dialog', { name: 'Entregador' });
    expect(dialog).toBe(paperOf());
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
  });
});

describe('Dialog variant="side-panel" at 390px', () => {
  it('is an edge-to-edge bottom sheet with rounded top corners, room above it, and a grip', () => {
    stubWindowWidth(390);
    render(<Opener />);
    fireEvent.click(screen.getByText('open'));

    const paper = paperOf();
    expect(paper).toHaveClass('MuiDrawer-paperAnchorBottom');
    const style = getComputedStyle(paper);
    expect(style.width).toBe('100%');
    expect(style.maxWidth).toBe('100%');
    // jsdom does not expand the shorthand into the four corners.
    expect(style.borderRadius).toBe('16px 16px 0 0');
    expect(style.maxHeight).toBe('calc(100% - 48px)');
    // jsdom drops `env()` from the computed style, so read the rule emotion wrote.
    expect(injectedCss()).toContain('padding-bottom:env(safe-area-inset-bottom, 0px)');

    const grip = gripOf();
    expect(grip).not.toBeNull();
    expect(grip).toHaveAttribute('aria-hidden', 'true');
    // The grip sits above the header, as the first thing in the sheet.
    expect(paper.firstElementChild).toBe(grip);
  });

  it('is a modal dialog named by its title, and focus lands inside it', async () => {
    stubWindowWidth(390);
    render(<Opener />);
    fireEvent.click(screen.getByText('open'));

    const dialog = screen.getByRole('dialog', { name: 'Entregador' });
    expect(dialog).toBe(paperOf());
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
  });
});

describe('Dialog variant="side-panel" at either width', () => {
  it.each([1280, 390])('closes from its header with the caller\'s close label at %ipx', (width) => {
    stubWindowWidth(width);
    const onClose = vi.fn();
    render(<Opener onClose={onClose} />);
    fireEvent.click(screen.getByText('open'));

    fireEvent.click(screen.getByRole('button', { name: 'Fechar painel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith();
  });

  it.each([1280, 390])('opens above a held sheet at %ipx', (width) => {
    stubWindowWidth(width);
    function OverSheet(): ReactElement {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            open
          </button>
          <Sheet open controlled position="bottom" zIndex={1400} dataTestId="s" onOpenChange={() => undefined}>
            <p>form</p>
          </Sheet>
          <Dialog open={open} variant="side-panel" title="Entregador">
            <p>body</p>
          </Dialog>
        </>
      );
    }
    render(<OverSheet />);
    fireEvent.click(screen.getByText('open'));
    const z = (element: Element | null): number => Number(getComputedStyle(element as HTMLElement).zIndex);
    const sheet = screen.getByText('form').closest('.MuiDrawer-root');
    const panel = screen.getByText('body').closest('.MuiDrawer-root');
    expect(z(panel)).toBeGreaterThan(z(sheet));
  });

  it('leaves the existing drawer variant as it was: right-anchored, no dialog role, no grip, at 390px too', () => {
    stubWindowWidth(390);
    render(
      <Dialog open variant="drawer" size="xs">
        <DialogContent>body</DialogContent>
      </Dialog>,
    );
    const paper = paperOf();
    expect(paper).toHaveClass('MuiDrawer-paperAnchorRight');
    expect(paper).not.toHaveAttribute('role', 'dialog');
    expect(gripOf()).toBeNull();
  });
});
