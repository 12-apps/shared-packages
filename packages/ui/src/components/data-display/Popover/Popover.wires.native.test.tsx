/**
 * What the native `Popover` hands to the parts it is made of, where the drawing alone does not show it.
 * `ScrollView` is recorded because react-native-web has no keyboard for `keyboardShouldPersistTaps` to act on.
 */
import { act, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Popover } from './index.native';
import { POPOVER_BORDER } from './Popover.metrics';
import { measureInWindowLate } from '../../../__tests__/device-host.native';
import { anchorAt, drawnAt, layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import type { MeasurableNode } from '../../../platform/use-anchored-panel.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { Button } from '../../form/Button/Button.native';
import { Text } from '../../typography/Text/Text.native';
import { Portal, PortalHost } from '../../utility/Portal/index.native';

const scrollView = vi.fn<(props: Record<string, unknown>) => void>();

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const ScrollView = React.forwardRef<unknown, Record<string, unknown>>(function ScrollView(props, ref) {
    scrollView(props);
    return React.createElement(actual.ScrollView as React.ElementType, { ...props, ref });
  });
  return { ...actual, ScrollView };
});

const UNDER = { vertical: 'bottom', horizontal: 'left' } as const;
let layout: LaidOut;
beforeEach(() => {
  scrollView.mockClear();
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 100 });
});
afterEach(() => {
  layout.undo();
  vi.restoreAllMocks();
});

describe('Popover (native), what it hands to its parts', () => {
  it('names the dialog, not only the paper', async () => {
    render(<Popover open anchorEl={anchorAt(60, 200)} aria-label="Dica"><Text>Conteúdo</Text></Popover>);
    expect(await screen.findByRole('dialog', { name: 'Dica' })).toBeTruthy();
  });

  it('gives the first tap to its content while the keyboard is up', () => {
    render(<Popover open anchorEl={anchorAt(60, 200)}><Text>Conteúdo</Text></Popover>);
    expect(scrollView).toHaveBeenLastCalledWith(expect.objectContaining({ keyboardShouldPersistTaps: 'handled' }));
  });

  it.each([
    ['a notice', { nonModal: true }],
    ['a bare popover', { variant: 'bare' as const }],
  ])('does not scroll %s', (_name, props) => {
    render(<Popover {...props} open anchorEl={anchorAt(60, 200)}><Text>Conteúdo</Text></Popover>);
    expect(scrollView).not.toHaveBeenCalled();
  });

  it('writes a string in the ink of the theme', () => {
    const { palette } = createUiTheme();
    const probe = document.createElement('i');
    probe.style.color = palette.text.primary;
    render(<Popover open anchorEl={anchorAt(60, 200)}>Conteúdo</Popover>);
    expect(getComputedStyle(screen.getByText('Conteúdo')).color).toBe(probe.style.color);
  });

  it('draws the edge and the corners of its paper from the theme', () => {
    const { palette, radius } = createUiTheme();
    const probe = document.createElement('i');
    probe.style.borderTopColor = alpha(palette.divider, POPOVER_BORDER.alpha);
    render(<Popover open anchorEl={anchorAt(60, 200)}><Text>Conteúdo</Text></Popover>);
    const style = getComputedStyle(screen.getByTestId('popover-content-paper'));
    expect(style.borderTopColor).toBe(probe.style.borderTopColor);
    expect(style.borderTopLeftRadius).toBe(`${radius.md}px`);
  });

  it('covers the window with a backdrop that a reader and the keyboard pass over', () => {
    render(<Popover open anchorEl={anchorAt(60, 200)}><Text>Conteúdo</Text></Popover>);
    const backdrop = screen.getByTestId('popover-content-backdrop');
    expect(backdrop.getAttribute('aria-hidden')).toBe('true');
    // eslint-disable-next-line test-flakiness/no-focus-check -- an attribute written at render, not where the focus is.
    expect(backdrop.hasAttribute('tabindex')).toBe(false);
    expect(getComputedStyle(backdrop)).toMatchObject({ position: 'absolute', left: '0px', top: '0px', right: '0px', bottom: '0px' });
  });

  it('lays a notice out over the window, taking no room in the view it is written in', () => {
    render(<Popover nonModal open anchorEl={anchorAt(60, 200)}><Text>Aviso</Text></Popover>);
    const layer = screen.getByTestId('popover-content-paper').parentElement!;
    expect(getComputedStyle(screen.getByTestId('popover-content'))).toMatchObject({ position: 'absolute', width: '0px', height: '0px' });
    expect(getComputedStyle(layer)).toMatchObject({ position: 'absolute', width: '320px', height: '568px' });
  });

  it('draws a notice over the screen it is written in', () => {
    render(<Popover nonModal open anchorEl={anchorAt(60, 200)}><Text>Aviso</Text></Popover>);
    expect(getComputedStyle(screen.getByTestId('popover-content')).zIndex).toBe(String(createUiTheme().zIndex.tooltip));
  });
});

describe('Popover (native), before its place is known', () => {
  it('waits out of sight, at the corner of its layer, until it has its own size', async () => {
    const quiet = layOut({ width: 320, height: 568 }, { width: 200, height: 100 }, { quiet: true });
    render(<Popover open anchorEl={anchorAt(60, 200)}><Text>Conteúdo</Text></Popover>);
    const paper = screen.getByTestId('popover-content-paper');
    expect(drawnAt(paper).right).toBeLessThan(0);
    expect(getComputedStyle(paper)).toMatchObject({ position: 'absolute', left: '0px', top: '0px' });
    await quiet.settle();
    expect(drawnAt(paper)).toMatchObject({ left: 60, top: 200 });
  });

  it('shows a notice only once its layer is measured, and hides it in the render that closes it', async () => {
    measureInWindowLate();
    const shown: string[] = [];
    const look = (): void => void shown.push(screen.getByTestId('popover-content').style.opacity);
    const anchorEl = anchorAt(60, 200);
    // The profiler answers at each commit, before any effect corrects it.
    const draw = (open: boolean) => (
      <React.Profiler id="notice" onRender={look}>
        <Popover nonModal keepMounted open={open} anchorEl={anchorEl}><Text>Aviso</Text></Popover>
      </React.Profiler>
    );
    const { rerender } = render(draw(true));
    expect(shown.at(-1)).toBe('0');
    await waitFor(() => expect(shown.at(-1)).toBe('1'));
    shown.length = 0;
    rerender(draw(false));
    expect(new Set(shown)).toEqual(new Set(['0']));
  });

  it('does not measure the layer of a closed notice', () => {
    const anchorEl = anchorAt(60, 200);
    const draw = (open: boolean) => <Popover nonModal keepMounted open={open} anchorEl={anchorEl}><Text>Aviso</Text></Popover>;
    const { rerender } = render(draw(false));
    const layer = screen.getByTestId('popover-content') as HTMLElement & Required<MeasurableNode>;
    const measure = vi.spyOn(layer, 'measureInWindow');
    rerender(draw(false));
    expect(measure).not.toHaveBeenCalled();
    rerender(draw(true));
    expect(measure).toHaveBeenCalled();
  });
});

describe('Popover (native), after a render that moved its anchor', () => {
  it.each([false, true] as const)('follows it, nonModal %s', async (nonModal) => {
    const anchorEl = anchorAt(60, 200);
    const draw = () => (
      <Popover nonModal={nonModal} open anchorEl={anchorEl} anchorOrigin={UNDER}><Text>Aviso</Text></Popover>
    );
    const { rerender } = render(draw());
    const paper = (): HTMLElement => screen.getByTestId('popover-content-paper');
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 60, top: 220 }));
    anchorEl.measureInWindow.mockImplementation((done) => done(60, 250, 40, 20));
    rerender(draw());
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 60, top: 270 }));
  });

  it('drops an answer that comes after a newer one', async () => {
    const answers: Array<(x: number, y: number, width: number, height: number) => void> = [];
    const anchorEl = { measureInWindow: vi.fn((done: (typeof answers)[number]) => void answers.push(done)) };
    const draw = () => <Popover open anchorEl={anchorEl}><Text>Aviso</Text></Popover>;
    const { rerender } = render(draw());
    rerender(draw());
    act(() => answers.at(-1)!(60, 250, 40, 20));
    act(() => answers[0]!(60, 200, 40, 20));
    await waitFor(() => expect(drawnAt(screen.getByTestId('popover-content-paper'))).toMatchObject({ left: 60, top: 250 }));
  });

  it.each([
    ['down', 120],
    ['to the corner of the window', 0],
  ])('keeps a notice at its place when the view it is written in moved %s', async (_name, y) => {
    const box = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(30, 70, 0, 0));
    const anchorEl = anchorAt(60, 200);
    const draw = () => <Popover nonModal open anchorEl={anchorEl}><Text>Aviso</Text></Popover>;
    const { rerender } = render(draw());
    const layer = (): HTMLElement => screen.getByTestId('popover-content-paper').parentElement!;
    await waitFor(() => expect(layer().style.top).toBe('-70px'));
    box.mockReturnValue(new DOMRect(0, y, 0, 0));
    rerender(draw());
    await waitFor(() => expect(Math.abs(Number.parseFloat(layer().style.top))).toBe(y));
    expect(Math.abs(Number.parseFloat(layer().style.left))).toBe(0);
  });

  it('measures once per render, and an anchor that did not move asks for no other', async () => {
    const laid = layOut({ width: 320, height: 568 }, { width: 200, height: 100 });
    const anchorEl = anchorAt(60, 200);
    const draw = () => <Popover open anchorEl={anchorEl}><Text>Aviso</Text></Popover>;
    const { rerender } = render(draw());
    await laid.settle();
    anchorEl.measureInWindow.mockClear();
    rerender(draw());
    await laid.settle();
    expect(anchorEl.measureInWindow).toHaveBeenCalledTimes(1);
  });
});

describe('Popover (native), when its anchor goes away', () => {
  const LOST = [
    ['is null', null],
    ['is a node that cannot be measured', {}],
    ['is measured as nothing, as an unmounted or hidden view is', anchorAt(0, 0, 0, 0)],
  ] as const;
  const cases = LOST.flatMap(([name, lost]) => [false, true].map((nonModal) => [name, nonModal, lost] as const));
  const draw = (nonModal: boolean, open: boolean, anchorEl: MeasurableNode | null) => (
    <Popover nonModal={nonModal} open={open} anchorEl={anchorEl} anchorOrigin={UNDER}><Text>Aviso</Text></Popover>
  );
  const paper = (): HTMLElement => screen.getByTestId('popover-content-paper');

  it.each(cases)('stays where it is when the anchor %s, nonModal %s', async (_name, nonModal, lost) => {
    const laid = layOut({ width: 320, height: 568 }, { width: 200, height: 100 });
    const { rerender } = render(draw(nonModal, true, anchorAt(60, 200)));
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 60, top: 220 }));
    rerender(draw(nonModal, true, lost));
    await laid.settle();
    expect(drawnAt(paper())).toMatchObject({ left: 60, top: 220 });
    rerender(draw(nonModal, true, anchorAt(80, 240)));
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 80, top: 260 }));
  });

  it.each(cases)('opens again at the corner, not at its last place, when the anchor %s, nonModal %s', async (_name, nonModal, lost) => {
    const { rerender } = render(draw(nonModal, true, anchorAt(60, 200)));
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 60, top: 220 }));
    rerender(draw(nonModal, false, lost));
    rerender(draw(nonModal, true, lost));
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 16, top: 16 }));
  });
});

describe('Popover (native), with a Portal', () => {
  const layer = (): HTMLElement => screen.getByTestId('portal-host-layer');
  const paper = (): HTMLElement => screen.getByTestId('popover-content-paper');

  it('draws a notice written in a Portal in the layer of the host, by its anchor, wherever the host is', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 30, 0, 0));
    const draw = (anchorEl: MeasurableNode) => (
      <PortalHost><Portal><Popover nonModal open anchorEl={anchorEl} anchorOrigin={UNDER}><Text>Aviso</Text></Popover></Portal></PortalHost>
    );
    const { rerender } = render(draw(anchorAt(60, 200)));
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 60, top: 220 }));
    expect(layer().contains(paper())).toBe(true);
    expect(paper().parentElement!.style.top).toBe('-30px');
    rerender(draw(anchorAt(60, 250)));
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 60, top: 270 }));
  });

  it('opens a modal popover from a Portal by its anchor, above the layer of the host', async () => {
    render(<PortalHost><Portal><Popover open anchorEl={anchorAt(60, 200)} anchorOrigin={UNDER}><Text>Dica</Text></Popover></Portal></PortalHost>);
    await waitFor(() => expect(drawnAt(paper())).toMatchObject({ left: 60, top: 220 }));
    expect(screen.getByRole('dialog').contains(paper())).toBe(true);
    expect(layer().contains(paper())).toBe(false);
  });

  it('draws a Portal with a host of its own inside a modal popover', async () => {
    render(
      <Popover open anchorEl={anchorAt(60, 200)}><PortalHost><Portal><Text>Dentro</Text></Portal></PortalHost></Popover>,
    );
    expect((await screen.findByRole('dialog')).contains(screen.getByText('Dentro'))).toBe(true);
  });
});

describe('Popover (native), where the focus goes on react-native-web', () => {
  it('opens on the first thing in its content that takes the focus, not on the backdrop', async () => {
    render(<Popover open anchorEl={anchorAt(60, 200)}><Button>Entendi</Button></Popover>);
    await screen.findByRole('dialog');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Entendi' })));
  });

  it('opens on the dialog when its content is only text', async () => {
    render(<Popover open anchorEl={anchorAt(60, 200)}><Text>Aviso</Text></Popover>);
    await screen.findByRole('dialog');
    await waitFor(() => {
      expect(document.activeElement).not.toBe(document.body);
      expect(document.activeElement!.contains(screen.getByTestId('popover-content-paper'))).toBe(true);
    });
  });

  it('cancels the click a browser sends after a touch outside, which would reach what was covered', () => {
    const onClose = vi.fn();
    render(<Popover open anchorEl={anchorAt(60, 200)} onClose={onClose}><Text>Aviso</Text></Popover>);
    const backdrop = screen.getByTestId('popover-content-backdrop');
    const touch = { identifier: 1, target: backdrop, pageX: 5, pageY: 5, clientX: 5, clientY: 5 };
    fireEvent.touchStart(backdrop, { touches: [touch], changedTouches: [touch] });
    const end = createEvent.touchEnd(backdrop, { touches: [], changedTouches: [touch] });
    fireEvent(backdrop, end);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(end.defaultPrevented).toBe(true);
  });
});
