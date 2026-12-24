/**
 * The neutral paper style, the `bare` look and the non-modal notice.
 */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Popover, type PopoverProps } from '../index';
import { noticeOffset } from '../Popover.notice';

function anchor(): HTMLElement {
  const element = document.createElement('button');
  document.body.appendChild(element);
  return element;
}

const paperOf = (props: Partial<PopoverProps>): CSSStyleDeclaration => {
  render(
    <Popover open anchorEl={anchor()} {...props} PaperProps={{ 'data-testid': 'paper', ...props.PaperProps } as never}>
      content
    </Popover>,
  );
  return getComputedStyle(screen.getByTestId('paper'));
};

describe('Popover paperStyle', () => {
  it('sets the corners, the overflow and the gap, in rem', () => {
    const style = paperOf({
      paperStyle: { borderRadius: 16, borderTopLeftRadius: 0, overflow: 'visible', marginTop: -8 },
    });
    expect(style.borderRadius).toBe('1rem');
    expect(style.borderTopLeftRadius).toMatch(/^0(rem|px)$/);
    expect(style.overflow).toBe('visible');
    expect(style.marginTop).toBe('-0.5rem');
  });

  it('only narrows the caps the popover already has', () => {
    const style = paperOf({ maxWidth: 320, paperStyle: { maxWidth: '90%', maxHeight: '50vh' } });
    expect(style.maxWidth).toBe('min(20rem, 90%)');
    expect(style.maxHeight).toBe('min(calc(100% - 2rem), 50vh)');
  });

  it("gives way to the caller's own PaperProps.sx", () => {
    const style = paperOf({ paperStyle: { borderRadius: 16 }, PaperProps: { sx: { borderRadius: '3px' } } });
    expect(style.borderRadius).toBe('3px');
  });
});

describe('Popover variant bare', () => {
  it('paints nothing in either mode', () => {
    for (const mode of ['light', 'dark'] as const) {
      const { unmount } = render(
        <ThemeProvider theme={createTheme({ palette: { mode } })}>
          <Popover open anchorEl={anchor()} variant="bare" PaperProps={{ 'data-testid': mode } as never}>content</Popover>
        </ThemeProvider>,
      );
      const style = getComputedStyle(screen.getByTestId(mode));
      expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)');
      expect(style.backgroundImage).toBe('none');
      expect(style.boxShadow).toBe('none');
      expect(style.borderTopWidth).toBe('0px');
      expect(style.overflow).toBe('visible');
      unmount();
    }
  });
});

describe('Popover nonModal', () => {
  it('leaves the page to the reader and the pointer: no dialog, no backdrop, nothing hidden but itself', () => {
    const onPress = vi.fn();
    const { container } = render(
      <>
        <button type="button" onClick={onPress}>Mais</button>
        <Popover nonModal open anchorEl={anchor()}>Aviso</Popover>
      </>,
    );
    const root = screen.getByTestId('popover-content');
    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(root).toHaveStyle({ pointerEvents: 'none' });
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(document.querySelector('.MuiBackdrop-root')).toBeNull();
    expect(container).not.toHaveAttribute('aria-hidden');
    const button = screen.getByRole('button', { name: 'Mais' });
    fireEvent.click(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('is drawn at the height of a tooltip, over the bars and the dialogs of the page', () => {
    render(<Popover nonModal open anchorEl={anchor()}>Aviso</Popover>);
    expect(getComputedStyle(screen.getByTestId('popover-content')).zIndex).toBe(String(createTheme().zIndex.tooltip));
  });

  it('is a modal popover without the prop', () => {
    render(<Popover open anchorEl={anchor()}>Aviso</Popover>);
    expect(document.querySelector('.MuiBackdrop-root')).not.toBeNull();
  });

  it('unmounts when closed unless keepMounted', async () => {
    const at = anchor();
    const draw = (open: boolean, keepMounted: boolean) => (
      <Popover nonModal open={open} keepMounted={keepMounted} anchorEl={at}>Aviso</Popover>
    );
    const { rerender } = render(draw(true, false));
    rerender(draw(false, false));
    await waitFor(() => expect(screen.queryByText('Aviso')).toBeNull());
    rerender(draw(false, true));
    const kept = screen.getByText('Aviso');
    await waitFor(() => expect(kept).not.toBeVisible());
    rerender(draw(true, true));
    expect(screen.getByText('Aviso')).toBe(kept);
    expect(kept).toBeVisible();
  });

  it('gives its root the ref, the id, the test id and the data attributes, and no modal prop', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const ref = React.createRef<HTMLDivElement>();
    const extra = { 'data-ui-overlay': 'notice' };
    render(
      <Popover ref={ref} nonModal open anchorEl={anchor()} id="n" dataTestId="notice" onClose={vi.fn()} disableScrollLock paperStyle={{ marginTop: 8 }} {...extra}>
        Aviso
      </Popover>,
    );
    const root = screen.getByTestId('notice');
    expect(ref.current).toBe(root);
    expect(root).toHaveAttribute('id', 'n');
    expect(root).toHaveAttribute('data-ui-overlay', 'notice');
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it("caps the paper by the window, since its parent is only as wide as the paper", () => {
    const style = paperOf({ nonModal: true, maxWidth: 320, paperStyle: { maxWidth: '50%' } });
    expect(style.maxWidth).toBe('min(calc(100vw - 2rem), 20rem, 50vw)');
    expect(style.maxHeight).toBe('calc(100vh - 2rem)');
  });

  it.each([
    ['top left on top left', 'top', 'left', 'top', 'left', 30, -20],
    ['under, starting together', 'bottom', 'left', 'top', 'left', 30, 0],
    ['above, ending together', 'top', 'right', 'bottom', 'right', -30, -70],
    ['centred under', 'bottom', 'center', 'top', 'center', 0, 0],
    ['by numbers', 5, 10, 0, 0, 40, -15],
  ] as const)('places the paper as the origins say: %s', (_name, ay, ax, py, px, skidding, distance) => {
    const offset = noticeOffset({ vertical: ay, horizontal: ax }, { vertical: py, horizontal: px }, 0);
    const boxes = { reference: { width: 40, height: 20 }, popper: { width: 100, height: 50 } };
    expect(offset(boxes)).toEqual([skidding, distance]);
    expect(noticeOffset({ vertical: ay, horizontal: ax }, { vertical: py, horizontal: px }, 8)(boxes)).toEqual([
      skidding,
      distance + 8,
    ]);
  });

  describe('a 200 by 50 paper in a window 320 wide', () => {
    // jsdom lays nothing out: the sizes the placement reads are given here.
    const given = [
      { target: document.documentElement, sizes: { clientWidth: 320, clientHeight: 568 } },
      { target: HTMLElement.prototype, sizes: { offsetWidth: 200, offsetHeight: 50 } },
    ];
    beforeEach(() => {
      for (const { target, sizes } of given) {
        for (const [key, value] of Object.entries(sizes)) {
          Object.defineProperty(target, key, { configurable: true, get: () => value });
        }
      }
    });
    afterEach(() => {
      for (const { target, sizes } of given) for (const key of Object.keys(sizes)) Reflect.deleteProperty(target, key);
    });

    it.each([
      ['lands by its origins and its gap', 60, 200, 60, 228],
      ['keeps the gap to the right edge', 270, 200, 104, 228],
      ['keeps the gap to the bottom edge and does not flip', 60, 530, 60, 502],
    ])('%s', async (_name, x, y, left, top) => {
      const anchorEl = { nodeType: 1 as const, getBoundingClientRect: () => new DOMRect(x, y, 40, 20) };
      render(
        <Popover
          nonModal
          open
          anchorEl={anchorEl as PopoverProps['anchorEl']}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
          paperStyle={{ marginTop: 8 }}
        >
          Aviso
        </Popover>,
      );
      const root = screen.getByTestId('popover-content');
      await waitFor(() => expect(root.style.transform).toBe(`translate(${left}px, ${top}px)`));
    });

    const atPoint = (top: number, left: number, props: Partial<PopoverProps> = {}) => (
      <Popover nonModal open anchorReference="anchorPosition" anchorPosition={{ top, left }} {...props}>Aviso</Popover>
    );
    const landsAt = (left: number, top: number) =>
      waitFor(() => expect(screen.getByTestId('popover-content').style.transform).toBe(`translate(${left}px, ${top}px)`));

    it('opens at a position and moves to the next one', async () => {
      const { rerender } = render(atPoint(200, 60));
      await landsAt(60, 200);
      rerender(atPoint(320, 24));
      await landsAt(24, 320);
      rerender(atPoint(200, 300));
      await landsAt(104, 200);
    });

    it.each([
      ['at the right edge', 318, 200, 104, 200],
      ['at the bottom edge', 60, 566, 60, 502],
      ['past the right and the bottom', 5000, 5000, 104, 502],
      ['past the left and the top', -400, -400, 16, 16],
      ['at zero', 0, 0, 16, 16],
    ])('stays in the window from a position %s, as the modal popover does', async (_name, x, y, left, top) => {
      render(atPoint(y, x));
      await landsAt(left, top);
      vi.stubGlobal('innerWidth', 320);
      vi.stubGlobal('innerHeight', 568);
      render(
        <Popover
          open
          anchorReference="anchorPosition"
          anchorPosition={{ top: y, left: x }}
          PaperProps={{ 'data-testid': 'modal-paper' } as never}
        >
          Aviso
        </Popover>,
      );
      await waitFor(() => expect(screen.getByTestId('modal-paper')).toHaveStyle({ left: `${left}px`, top: `${top}px` }));
      vi.unstubAllGlobals();
    });

    it('reads the position over the anchor and its origin, and keeps the origin and the gap of the paper', async () => {
      render(
        atPoint(200, 60, {
          anchorEl: anchor(),
          anchorOrigin: { vertical: 200, horizontal: 40 },
          transformOrigin: { vertical: 'bottom', horizontal: 'left' },
          paperStyle: { marginTop: 8 },
        }),
      );
      await landsAt(60, 158);
    });

    it('reads the position only when the reference asks for it, and the anchor when there is no position', async () => {
      const anchorEl = { nodeType: 1 as const, getBoundingClientRect: () => new DOMRect(30, 100, 40, 20) } as PopoverProps['anchorEl'];
      const { rerender } = render(atPoint(200, 60, { anchorEl, anchorReference: undefined }));
      await landsAt(30, 100);
      rerender(atPoint(200, 60, { anchorEl }));
      await landsAt(60, 200);
      rerender(atPoint(200, 60, { anchorEl, anchorPosition: undefined }));
      await landsAt(30, 100);
    });

    it.each([
      ['in a portal', false],
      ['in its place', true],
    ])('lands on its point after a server render, with no mismatch: %s', async (_name, disablePortal) => {
      const page = document.createElement('div');
      vi.stubGlobal('document', undefined);
      try {
        page.innerHTML = renderToString(atPoint(200, 60, { disablePortal }));
      } finally {
        vi.unstubAllGlobals();
      }
      expect(page.textContent).toBe(disablePortal ? 'Aviso' : '');
      document.body.appendChild(page);
      const written = page.firstElementChild;
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const onRecoverableError = vi.fn();
      const root = await act(async () => hydrateRoot(page, atPoint(200, 60, { disablePortal }), { onRecoverableError }));
      await landsAt(60, 200);
      if (disablePortal) expect(screen.getByTestId('popover-content')).toBe(written);
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(error).not.toHaveBeenCalled();
      error.mockRestore();
      await act(async () => root.unmount());
      page.remove();
    });

    it('is drawn at a position in the container the caller gives, else in the body', () => {
      const container = document.body.appendChild(document.createElement('section'));
      const { unmount } = render(atPoint(200, 60, { container }));
      expect(screen.getByTestId('popover-content').parentElement).toBe(container);
      unmount();
      render(atPoint(200, 60));
      expect(screen.getByTestId('popover-content').parentElement).toBe(document.body);
      container.remove();
    });

    it('keeps its popper when the same position comes in a new object', async () => {
      const removed = vi.spyOn(window, 'removeEventListener');
      const rebuilt = () => removed.mock.calls.filter(([type]) => type === 'resize').length;
      const { rerender } = render(atPoint(200, 60));
      await landsAt(60, 200);
      rerender(atPoint(200, 60));
      expect(rebuilt()).toBe(0);
      rerender(atPoint(320, 24));
      await landsAt(24, 320);
      expect(rebuilt()).toBe(1);
      removed.mockRestore();
    });
  });

  describe('held to an anchor', () => {
    const box = { nodeType: 1 as const, getBoundingClientRect: () => new DOMRect(60, 200, 40, 20) };
    const notice = (anchorEl: PopoverProps['anchorEl'], props: Partial<PopoverProps> = {}) => (
      <Popover nonModal open anchorEl={anchorEl} {...props}>Aviso</Popover>
    );

    it.each([
      ['an object', box],
      ['a function that gives one', () => box],
      ['a function that gives nothing yet', () => null],
      ['a function whose ref was never set', () => undefined as unknown as null],
    ])('is drawn in the body, or in the container given, when the anchor is %s', (_name, anchorEl) => {
      const container = document.body.appendChild(document.createElement('section'));
      const { unmount } = render(notice(anchorEl));
      expect(screen.getByTestId('popover-content').parentElement).toBe(document.body);
      unmount();
      render(notice(anchorEl, { container }));
      expect(screen.getByTestId('popover-content').parentElement).toBe(container);
      container.remove();
    });

    it.each([
      ['an element', (element: HTMLElement) => element],
      ['a function that gives one', (element: HTMLElement) => () => element],
    ])('is drawn in the document of its anchor when the anchor is %s', (_name, held) => {
      const frame = document.body.appendChild(document.createElement('iframe'));
      const page = frame.contentDocument!;
      const button = page.body.appendChild(page.createElement('button'));
      const { unmount } = render(notice(held(button)));
      expect(page.body.querySelector('[data-testid="popover-content"]')?.textContent).toBe('Aviso');
      unmount();
      frame.remove();
    });

    describe('that one function finds only later, in a frame', () => {
      /** An anchor in a frame of its own, which `find` gives once `mount` has been called. */
      const lateAnchor = () => {
        const frame = document.body.appendChild(document.createElement('iframe'));
        const page = frame.contentDocument!;
        const held = new Set<HTMLElement>();
        return {
          mount: () => void held.add(page.body.appendChild(page.createElement('button'))),
          lose: () => held.clear(),
          find: () => [...held][0] ?? null,
          drawn: () => page.body.querySelector<HTMLElement>('[data-testid="popover-content"]'),
          remove: () => frame.remove(),
        };
      };

      it.each([
        ['when it opens, kept mounted', { open: false, keepMounted: true }],
        ['at the next render, open from the start', { open: true }],
      ])('is drawn in the document of its anchor %s', (_name, before) => {
        const anchorEl = lateAnchor();
        const { rerender, unmount } = render(notice(anchorEl.find, before));
        expect(screen.getByText('Aviso').ownerDocument).toBe(document);
        anchorEl.mount();
        rerender(notice(anchorEl.find, { ...before, open: true }));
        expect(anchorEl.drawn()?.textContent).toBe('Aviso');
        expect(screen.queryAllByText('Aviso')).toHaveLength(0);
        unmount();
        anchorEl.remove();
      });

      it('stays there while the function gives nothing again', () => {
        const anchorEl = lateAnchor();
        anchorEl.mount();
        const { rerender, unmount } = render(notice(anchorEl.find));
        const drawn = anchorEl.drawn();
        anchorEl.lose();
        rerender(notice(anchorEl.find, { id: 'aviso' }));
        expect(drawn?.id).toBe('aviso');
        expect(anchorEl.drawn()).toBe(drawn);
        unmount();
        anchorEl.remove();
      });
    });
  });
});
