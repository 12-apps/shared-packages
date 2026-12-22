import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type { View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Popover, type PopoverProps } from './index.native';
import { anchorAt, drawnAt, layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { UiProvider } from '../../../provider/UiProvider.native';
import { Button } from '../../form/Button/Button.native';
import { Card } from '../../layout/Card/Card.native';
import { Text } from '../../typography/Text/Text.native';

/** jsdom lays nothing out: the paper's size and the window's are given here. */
const PAPER = { width: 200, height: 100 };
const WINDOW = { width: 320, height: 568 };

let layout: LaidOut;
beforeEach(() => {
  layout = layOut(WINDOW, PAPER);
});
afterEach(() => layout.undo());

const paper = (id = 'popover-content'): HTMLElement => screen.getByTestId(`${id}-paper`);
const landsAt = (x: number, y: number, id?: string): Promise<void> =>
  waitFor(() => expect(drawnAt(paper(id))).toMatchObject({ left: x, top: y }));

const tapOutside = (): void => {
  const backdrop = screen.getByTestId('popover-content-backdrop');
  fireEvent.mouseDown(backdrop);
  fireEvent.mouseUp(backdrop);
};

const UNDER = { vertical: 'bottom', horizontal: 'left' } as const;

describe('Popover (native)', () => {
  it('draws its children only while it is open', async () => {
    const props = { anchorEl: anchorAt(20, 40) };
    const { rerender } = render(<Popover {...props} open={false}><Text>Conteúdo</Text></Popover>);
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByText('Conteúdo')).toBeNull();
    rerender(<Popover {...props} open><Text>Conteúdo</Text></Popover>);
    expect(screen.getByText('Conteúdo')).toBeTruthy();
    rerender(<Popover {...props} open={false}><Text>Conteúdo</Text></Popover>);
    await waitFor(() => expect(screen.queryByText('Conteúdo')).toBeNull());
  });

  it('draws a string child inside a Text, which a device needs', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<Popover open anchorEl={anchorAt(20, 40)}>Só texto</Popover>);
    expect(screen.getByText('Só texto')).toBeTruthy();
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  describe('closing', () => {
    it('calls onClose once for a tap outside, and not for a tap on the paper', () => {
      const onClose = vi.fn();
      render(<Popover open anchorEl={anchorAt(20, 40)} onClose={onClose}><Text>Conteúdo</Text></Popover>);
      fireEvent.click(screen.getByText('Conteúdo'));
      expect(onClose).not.toHaveBeenCalled();
      tapOutside();
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('calls onClose for Back, which this renderer sends as Escape', () => {
      const onClose = vi.fn();
      render(<Popover open anchorEl={anchorAt(20, 40)} onClose={onClose}><Text>Conteúdo</Text></Popover>);
      fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('stays when no onClose was given', () => {
      render(<Popover open anchorEl={anchorAt(20, 40)}><Text>Conteúdo</Text></Popover>);
      tapOutside();
      fireEvent.keyUp(document, { key: 'Escape', code: 'Escape' });
      expect(screen.getByText('Conteúdo')).toBeTruthy();
    });
  });

  describe('place', () => {
    it.each([
      ['the default, top left on top left', undefined, undefined, 60, 200],
      ['under the anchor', UNDER, undefined, 60, 220],
      ['above it', { vertical: 'top', horizontal: 'left' }, { vertical: 'bottom', horizontal: 'left' }, 60, 100],
      ['ending where it ends', { vertical: 'bottom', horizontal: 'right' }, { vertical: 'top', horizontal: 'right' }, 60, 220],
    ] as const)('%s', async (name, anchorOrigin, transformOrigin, x, y) => {
      const anchorX = name.startsWith('ending') ? 220 : 60;
      render(
        <Popover open anchorEl={anchorAt(anchorX, 200)} anchorOrigin={anchorOrigin} transformOrigin={transformOrigin}>
          <Text>Conteúdo</Text>
        </Popover>,
      );
      await landsAt(x, y);
    });

    it.each([
      ['right', 300, 200, WINDOW.width - PAPER.width - 16, 220],
      ['left', 0, 200, 16, 220],
      ['bottom', 60, 548, 60, WINDOW.height - PAPER.height - 16],
      ['top', 60, -60, 60, 16],
    ] as const)('stays in the window with the anchor at the %s edge', async (_edge, ax, ay, x, y) => {
      render(<Popover open anchorEl={anchorAt(ax, ay)} anchorOrigin={UNDER}><Text>Conteúdo</Text></Popover>);
      await landsAt(x, y);
    });

    it('moves by paperStyle.marginTop', async () => {
      render(
        <Popover open anchorEl={anchorAt(60, 200)} anchorOrigin={UNDER} paperStyle={{ marginTop: 8 }}>
          <Text>Conteúdo</Text>
        </Popover>,
      );
      await landsAt(60, 228);
    });

    it('lands on a whole pixel beside an anchor at a fraction of one', async () => {
      render(<Popover open anchorEl={anchorAt(60.4, 200.6)}><Text>Conteúdo</Text></Popover>);
      await landsAt(60, 201);
    });

    it('is measured again each time it opens and when its anchor changes', async () => {
      const first = anchorAt(60, 200);
      const draw = (open: boolean, anchorEl = first) => (
        <Popover open={open} anchorEl={anchorEl} anchorOrigin={UNDER}><Text>Conteúdo</Text></Popover>
      );
      const { rerender } = render(draw(true));
      await landsAt(60, 220);
      rerender(draw(false));
      first.measureInWindow.mockImplementation((done) => done(80, 300, 40, 20));
      rerender(draw(true));
      await landsAt(80, 320);
      rerender(draw(true, anchorAt(30, 100)));
      await landsAt(30, 120);
    });

    it('is measured again when the window changes', async () => {
      const laid = layOut(WINDOW, PAPER);
      const anchorEl = anchorAt(60, 200);
      render(<Popover open anchorEl={anchorEl} anchorOrigin={UNDER}><Text>Conteúdo</Text></Popover>);
      await landsAt(60, 220);
      anchorEl.measureInWindow.mockImplementation((done) => done(90, 100, 40, 20));
      laid.resizeWindow({ width: WINDOW.height, height: WINDOW.width });
      await landsAt(90, 120);
    });

    it('opens in the corner with no anchor, and is out of sight until its anchor answers', async () => {
      const { rerender } = render(<Popover open anchorEl={null}><Text>Conteúdo</Text></Popover>);
      await landsAt(16, 16);
      rerender(<Popover open={false} anchorEl={null}><Text>Conteúdo</Text></Popover>);
      rerender(<Popover open anchorEl={{ measureInWindow: () => undefined }}><Text>Conteúdo</Text></Popover>);
      expect(drawnAt(paper())).toMatchObject({ left: -100000, top: -100000 });
    });

    describe('when its content changes size while it is open', () => {
      it.each([
        ['above its anchor, by its bottom', 'top', 'left', 'bottom', 'left', { left: 60, bottom: 300 }],
        ['under its anchor, by its top', 'bottom', 'left', 'top', 'left', { left: 60, top: 320 }],
        ['ending with its anchor, by its right', 'bottom', 'right', 'top', 'right', { right: 300, top: 320 }],
        ['above and ending with it, by both', 'top', 'right', 'bottom', 'right', { right: 300, bottom: 300 }],
      ] as const)('stays %s, before and after it is measured again', async (_name, ay, ax, py, px, held) => {
        layout.grow({ width: 120, height: 60 });
        render(
          <Popover
            open
            anchorEl={anchorAt(ax === 'left' ? 60 : 260, 300)}
            anchorOrigin={{ vertical: ay, horizontal: ax }}
            transformOrigin={{ vertical: py, horizontal: px }}
          >
            <Text>Conteúdo</Text>
          </Popover>,
        );
        await waitFor(() => expect(drawnAt(paper())).toMatchObject(held));
        for (const size of [{ width: 200, height: 180 }, { width: 100, height: 40 }]) {
          layout.grow(size);
          expect(drawnAt(paper())).toMatchObject(held);
          await layout.settle();
          expect(drawnAt(paper())).toMatchObject(held);
        }
      });
    });
  });

  describe('the paper', () => {
    const draw = (props: Partial<PopoverProps> = {}): CSSStyleDeclaration => {
      render(<Popover {...({ open: true, anchorEl: anchorAt(60, 200), ...props } as PopoverProps)}><Text>Conteúdo</Text></Popover>);
      return getComputedStyle(paper());
    };

    it.each([
      ['400 by default, less the window gap', {}, 288],
      ['maxWidth in px', { maxWidth: 260 }, 260],
      ['maxWidth of 1 or less, a share', { maxWidth: 0.5 }, 160],
      ['never wider than the window', { maxWidth: 900 }, 288],
      ['paperStyle.maxWidth narrows', { maxWidth: 260, paperStyle: { maxWidth: '50%' } }, 160],
      ['paperStyle.maxWidth never widens', { maxWidth: 200, paperStyle: { maxWidth: '90vw' } }, 200],
    ] as const)('width: %s', (_name, props, width) => {
      expect(draw(props).maxWidth).toBe(`${width}px`);
    });

    it.each([
      ['the window less its gap', {}, WINDOW.height - 32],
      ['paperStyle.maxHeight narrows', { paperStyle: { maxHeight: '50dvh' } }, WINDOW.height / 2],
      ['paperStyle.maxHeight never passes the window', { paperStyle: { maxHeight: 9000 } }, WINDOW.height - 32],
    ] as const)('height: %s', (_name, props, height) => {
      expect(draw(props).maxHeight).toBe(`${height}px`);
    });

    it('takes the corners of paperStyle, and nothing it does not name', () => {
      const style = draw({
        paperStyle: { borderRadius: 14, borderTopLeftRadius: 2, backgroundColor: 'red' } as PopoverProps['paperStyle'],
      });
      expect(style.borderTopLeftRadius).toBe('2px');
      expect(style.borderBottomRightRadius).toBe('14px');
      expect(style.backgroundColor).toBe('rgb(255, 255, 255)');
    });

    it.each(['default', 'glass', 'arrow'] as const)('%s paints a ground, an edge and a shadow', (variant) => {
      const style = draw({ variant });
      expect(style.backgroundColor).toBe('rgb(255, 255, 255)');
      expect(style.borderTopWidth).toBe('1px');
      expect(style.boxShadow).not.toBe('');
      expect(style.overflowX).toBe('hidden');
    });

    it('bare paints nothing and lets a child draw outside', () => {
      const style = draw({ variant: 'bare' });
      expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)');
      expect(style.borderTopWidth).toBe('0px');
      expect(style.boxShadow).toBe('');
      expect(style.overflowX).toBe('visible');
    });

    it('paperStyle.overflow decides over the variant', () => {
      expect(draw({ paperStyle: { overflow: 'visible' } }).overflowX).toBe('visible');
    });

    it('scrolls content taller than the window, and only where the paper clips', () => {
      const scrolls = (id: string): boolean =>
        [...paper(id).querySelectorAll('*')].some((node) => getComputedStyle(node).overflowY === 'auto');
      render(
        <>
          <Popover open anchorEl={anchorAt(60, 200)} dataTestId="clipped"><Text>Conteúdo</Text></Popover>
          <Popover open anchorEl={anchorAt(60, 200)} dataTestId="spilling" variant="bare"><Text>Conteúdo</Text></Popover>
        </>,
      );
      expect(scrolls('clipped')).toBe(true);
      expect(scrolls('spilling')).toBe(false);
    });

    it('is lifted off the page at night', () => {
      render(
        <UiProvider theme={{ mode: 'dark' }}>
          <Popover open anchorEl={anchorAt(60, 200)}><Text>Conteúdo</Text></Popover>
        </UiProvider>,
      );
      expect(getComputedStyle(paper()).backgroundColor).toBe('rgb(46, 46, 46)');
    });
  });

  it('names the paper, answers to its test id, and gives its ref', () => {
    const ref = React.createRef<View>();
    render(
      <Popover ref={ref} open anchorEl={anchorAt(60, 200)} aria-label="Dica" dataTestId="hint">
        <Text>Conteúdo</Text>
      </Popover>,
    );
    expect(screen.getByTestId('hint')).toBeTruthy();
    expect(paper('hint')).toHaveAttribute('aria-label', 'Dica');
    expect(ref.current).toBe(paper('hint'));
  });
});

describe('Popover (native), nonModal', () => {
  let anchor = anchorAt(60, 200);
  beforeEach(() => {
    anchor = anchorAt(60, 200);
  });

  it('has no dialog, no backdrop and no touch, and assistive technology does not see it', async () => {
    render(<Popover nonModal open anchorEl={anchor} anchorOrigin={UNDER}><Text>Aviso</Text></Popover>);
    await landsAt(60, 220);
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByRole('dialog')).toBeNull();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- never rendered: absence is the assertion, and render is synchronous.
    expect(screen.queryByTestId('popover-content-backdrop')).toBeNull();
    const root = screen.getByTestId('popover-content');
    expect(root).toHaveAttribute('aria-hidden', 'true');
    expect(getComputedStyle(root).pointerEvents).toBe('none');
    await waitFor(() => expect(getComputedStyle(root).opacity).toBe('1'));
  });

  it('measures its place from the corner of the window, wherever it is written', async () => {
    const box = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(30, 70, 0, 0));
    render(<Popover nonModal open anchorEl={anchor} anchorOrigin={UNDER}><Text>Aviso</Text></Popover>);
    const layer = paper().parentElement!;
    await waitFor(() => expect(layer.style.left).toBe('-30px'));
    expect(layer.style.top).toBe('-70px');
    await landsAt(60, 220);
    box.mockRestore();
  });

  // Its paper is drawn inside the card, so React's context still says "gradient card" (FUT-8028).
  it.each(['light', 'dark'] as const)('writes the page\u2019s ink when it is written inside a gradient Card, %s', async (mode) => {
    const notice = (inCard: boolean) => {
      const both = (
        <Popover nonModal open anchorEl={anchor}>
          <Text>Aviso</Text>
          <Button variant="ghost">Abrir</Button>
        </Popover>
      );
      return <UiProvider theme={{ mode }}>{inCard ? <Card variant="gradient">{both}</Card> : both}</UiProvider>;
    };
    const inks = (): string[] => ['Aviso', 'Abrir'].map((words) => getComputedStyle(screen.getByText(words)).color);
    const { unmount } = render(notice(false));
    const onThePage = inks();
    unmount();
    render(notice(true));
    expect(inks()).toEqual(onThePage);
  });

  it('does not take the focus', async () => {
    const draw = (open: boolean) => (
      <>
        <input autoFocus aria-label="Quantidade" />
        <Popover nonModal open={open} anchorEl={anchor}><Text>Aviso</Text></Popover>
      </>
    );
    const { rerender } = render(draw(false));
    const field = screen.getByLabelText('Quantidade');
    await waitFor(() => expect(field).toHaveFocus());
    rerender(draw(true));
    expect(screen.getByText('Aviso')).toBeTruthy();
    await waitFor(() => expect(field).toHaveFocus());
  });

  it('unmounts when closed, unless keepMounted, which keeps it out of sight', async () => {
    const draw = (open: boolean, keepMounted: boolean) => (
      <Popover nonModal open={open} keepMounted={keepMounted} anchorEl={anchor}><Text>Aviso</Text></Popover>
    );
    const { rerender } = render(draw(true, false));
    rerender(draw(false, false));
    await waitFor(() => expect(screen.queryByText('Aviso')).toBeNull());
    rerender(draw(false, true));
    const kept = screen.getByText('Aviso');
    const root = screen.getByTestId('popover-content');
    expect(getComputedStyle(root).opacity).toBe('0');
    rerender(draw(true, true));
    await waitFor(() => expect(getComputedStyle(root).opacity).toBe('1'));
    expect(screen.getByText('Aviso')).toBe(kept);
  });
});
