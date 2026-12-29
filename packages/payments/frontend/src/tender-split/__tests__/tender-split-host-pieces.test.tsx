// @vitest-environment jsdom
import Paper from '@mui/material/Paper';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Fragment, StrictMode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PT_BR_TENDER_SPLIT_COPY, TenderSplit, type TenderOption, type TenderPick } from '../index';

/** What a host adds around the question: its own control, its cards' width, a tender already picked. */
type Tender = 'CASH' | 'PIX';

const TENDERS: TenderOption<Tender>[] = [
  { id: 'CASH', label: 'Dinheiro', icon: null, givesChange: true },
  { id: 'PIX', label: 'Pix', icon: null, givesChange: false },
];
const PIX_ONLY = TENDERS.filter((tender) => tender.id === 'PIX');

type Props = Partial<Parameters<typeof TenderSplit<Tender>>[0]>;

const split = (props: Props): React.JSX.Element => (
  <TenderSplit
    tenders={TENDERS}
    totalCents={10000}
    copy={PT_BR_TENDER_SPLIT_COPY}
    locale="pt-BR"
    currency="BRL"
    onConfirm={() => undefined}
    onCancel={() => undefined}
    {...props}
  />
);

const at = (part: string): HTMLElement => screen.getByTestId(`tender-split-${part}`);
/** How many of a part are on screen. */
const shown = (part: string): number => screen.queryAllByTestId(`tender-split-${part}`).length;
const root = (): HTMLElement => screen.getByTestId('tender-split');

/** The rules emotion wrote for an element's own classes, container queries included. */
function declaredFor(element: Element): string {
  const own = [...element.classList].map((name) => `.${name}`);
  return [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .map((rule) => rule.cssText)
    .filter((css) => own.some((name) => css.includes(name)))
    .join('\n')
    .replace(/\s+/gu, ' ');
}
const heading = (part: string): Element => at(part).firstElementChild!;

afterEach(cleanup);

describe('TenderSplit beforeActions', () => {
  it('draws nothing more when the host passes none', () => {
    render(split({}));
    const bare = root().children.length;
    cleanup();
    render(split({ beforeActions: <p data-testid="question">Em qual caixa?</p> }));
    expect(root().children.length).toBe(bare + 1);
  });

  it('draws the host control in the panel, just above the actions row', () => {
    render(split({ beforeActions: <p data-testid="question">Em qual caixa?</p> }));
    const question = screen.getByTestId('question');
    expect(question.parentElement).toBe(root());
    expect(question.nextElementSibling).toBe(at('confirm').parentElement);
    expect(root().lastElementChild).toBe(at('confirm').parentElement);
  });

  it('keeps it out of the pinned foot, which stays the last child', () => {
    render(split({ pinActions: true, beforeActions: <p data-testid="question">Em qual caixa?</p> }));
    const foot = at('confirm').parentElement!.parentElement!;
    expect(root().lastElementChild).toBe(foot);
    expect(screen.getByTestId('question').nextElementSibling).toBe(foot);
    expect(foot.contains(screen.getByTestId('question'))).toBe(false);
  });
});

describe('TenderSplit pinned foot over the content', () => {
  /** The foot as the browser would measure it, since jsdom lays nothing out. Like the browser's, an observer hears only of what it observes, and again if asked twice. */
  function measuredFoot(first: number): { resize: (height: number) => void; observed: () => Element[] } {
    const size = { height: first };
    const observers = new Map<() => void, Element[]>();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const box = (left: number, top: number, height: number): DOMRect => ({ left, right: left + 300, top, bottom: top + height, height }) as DOMRect;
      if (declaredFor(this).includes('position: sticky')) return box(0, 0, size.height);
      // A host node says where it is: `data-under` px under the foot, `data-beside` px to its right.
      const { under, beside } = this.dataset;
      const tall = Number.parseFloat(this.style.height || '40');
      const drawn = under !== undefined && getComputedStyle(this).display !== 'none';
      return drawn ? box(Number(beside ?? 0), size.height + Number(under), tall) : ({ left: 0, right: 0, top: 0, bottom: 0, height: 0 } as DOMRect);
    });
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly elements: Element[] = [];
        constructor(measure: () => void) {
          observers.set(measure, this.elements);
        }
        observe(element: Element): void {
          this.elements.push(element);
        }
        disconnect(): void {
          this.elements.length = 0;
        }
      },
    );
    return {
      resize: (height) => {
        size.height = height;
        act(() => observers.forEach((elements, measure) => (elements.length > 0 ? measure() : undefined)));
      },
      observed: () => [...observers.values()].flatMap((elements) => [...elements]),
    };
  }

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  const inScroller = (props: Props): React.JSX.Element => (
    <div style={{ overflowY: 'auto', paddingBottom: 20 }}>{split(props)}</div>
  );
  const foot = (): Element => root().lastElementChild!;
  /** The foot's own generated box, under it. */
  const cover = (): string => /::after \{[^}]*\}/u.exec(declaredFor(foot()))?.[0] ?? '';
  const room = (element: Element): string => getComputedStyle(element).getPropertyValue('scroll-margin-bottom');

  it('scrolls a focused control clear of the foot and of the scroller padding under it', () => {
    measuredFoot(97);
    render(inScroller({ pinActions: true, beforeActions: <input data-testid="question" /> }));
    expect(room(at('option-CASH'))).toBe('117px');
    expect(room(screen.getByTestId('question'))).toBe('117px');
    // The foot is never under itself: its own controls ask for no room.
    expect(room(at('cancel'))).not.toBe('117px');
    expect(room(at('confirm'))).not.toBe('117px');
  });

  it('follows the foot when its actions stack or wrap', () => {
    const { resize, observed } = measuredFoot(97);
    render(inScroller({ pinActions: true }));
    expect(observed()).toEqual([foot()]);
    resize(140);
    expect(room(at('option-CASH'))).toBe('160px');
  });

  it('stops watching the foot when the panel goes away', () => {
    const { observed } = measuredFoot(97);
    const view = render(<StrictMode>{inScroller({ pinActions: true })}</StrictMode>);
    expect(observed()).toEqual([foot()]);
    view.unmount();
    expect(observed()).toEqual([]);
  });

  it('stops watching the foot when the host stops pinning the actions', () => {
    const { observed } = measuredFoot(97);
    const view = render(inScroller({ pinActions: true }));
    expect(observed()).toEqual([foot()]);
    view.rerender(inScroller({ pinActions: false }));
    expect(observed()).toEqual([]);
  });

  it('scrolls the host controls drawn after the panel clear of the foot too', () => {
    measuredFoot(97);
    render(
      <div style={{ overflowY: 'auto', paddingBottom: 20 }}>
        {split({ pinActions: true })}
        <button type="button" data-testid="after">Gaveta 1</button>
        <div>
          <input data-testid="inside-after" />
        </div>
      </div>,
    );
    expect(room(screen.getByTestId('after'))).toBe('117px');
    expect(room(screen.getByTestId('inside-after'))).toBe('117px');
  });

  it('covers the scroller padding under the foot with a part of the foot, which takes the tap, and ends with the panel', () => {
    measuredFoot(97);
    render(inScroller({ pinActions: true }));
    expect(cover()).toMatch(/content: ""; position: absolute; top: 100%; left: 0; right: 0; height: 20px; background-color: inherit;/u);
    // A shadow, or a cover that lets the pointer through, hides a card and leaves it open to a tap.
    expect(declaredFor(foot())).not.toMatch(/box-shadow|pointer-events/u);
    expect(declaredFor(root())).toContain('overflow-y: clip');
  });

  it('is cut by nothing else when the panel has its own box, which clips it', () => {
    measuredFoot(97);
    render(
      <div style={{ overflowY: 'auto', paddingBottom: 20 }}>
        {split({ pinActions: true })}
        <button type="button" data-under={0}>Gaveta 1</button>
      </div>,
    );
    expect(cover()).toContain('height: 20px;');
  });

  describe('in a panel the host flattens into its own box', () => {
    const COLUMN = { display: 'flex', flexDirection: 'column' } as const;
    const CONTENTS = { display: 'contents' } as const;
    const flat = (): React.JSX.Element => (
      <>
        <style>{'[data-testid="tender-split"] { display: contents } [data-testid="tender-split"] > :last-child { order: 2 }'}</style>
        {split({ pinActions: true })}
      </>
    );
    const control = (under: number, style?: React.CSSProperties, beside?: number): React.JSX.Element => (
      <button type="button" data-testid="control" data-under={under} data-beside={beside} style={style}>Gaveta 1</button>
    );
    const scroller = (inside: React.ReactNode, style: React.CSSProperties = COLUMN): React.JSX.Element => (
      <div data-testid="host" style={{ overflowY: 'auto', paddingBottom: 20, ...style }}>{inside}</div>
    );
    const flattened = (after: React.ReactNode): React.JSX.Element => scroller(<>{flat()}{after}</>);

    it('covers the padding when the foot is drawn last, whatever comes after the panel in the DOM', () => {
      measuredFoot(97);
      render(flattened(control(5, { order: 1 })));
      expect(cover()).toContain('height: 20px;');
    });

    it.each([2, 3])('leaves a host control drawn after the foot uncovered (order %i), and the content its room', (order) => {
      measuredFoot(97);
      render(flattened(control(0, { order })));
      expect(cover()).toContain('height: 0px;');
      expect(room(at('option-CASH'))).toBe('117px');
    });

    it.each([[16, 16], [32, 20]])('covers no more than the gap before that control (%ipx gap, %ipx covered)', (gap, covered) => {
      measuredFoot(97);
      render(flattened(control(gap, { order: 3 })));
      expect(cover()).toContain(`height: ${covered}px;`);
    });

    it.each([
      ['after the box that holds the panel', () => scroller(<><div style={COLUMN}>{flat()}</div>{control(6)}</>, {})],
      ['after two boxes that hold the panel', () => scroller(<><div><div style={COLUMN}>{flat()}</div></div><section data-under={6}>{control(6)}</section></>, {})],
      ['after the box, in a scroller that lays out a column', () => scroller(<><div style={COLUMN}>{flat()}</div>{control(6)}</>)],
      ['in one more flattened wrapper with the panel', () => scroller(<div style={CONTENTS}>{flat()}{control(6, { order: 3 })}</div>)],
      ['after a panel under two flattened wrappers', () => scroller(<><div style={CONTENTS}><div style={CONTENTS}>{flat()}</div></div>{control(6, { order: 3 })}</>)],
      ['in a flattened wrapper of its own', () => scroller(<>{flat()}<div style={CONTENTS}>{control(6, { order: 3 })}</div></>)],
      ['after a panel in a plain block, where no order counts', () => scroller(<>{flat()}{control(6, { order: 1 })}</>, {})],
    ])('ends the cover at a host control %s', (_where, layout) => {
      measuredFoot(97);
      render(layout());
      expect(cover()).toContain('height: 6px;');
    });

    it.each([{ display: 'none' }, { height: 0 }, { position: 'fixed' as const }, { position: 'absolute' as const }])('ignores a host node that takes no room after the foot (%o)', (style) => {
      measuredFoot(97);
      render(flattened(control(0, { order: 3, ...style })));
      expect(cover()).toContain('height: 20px;');
    });

    it.each([300, -300])('ignores a host node beside the foot (%ipx)', (beside) => {
      measuredFoot(97);
      render(flattened(control(0, { order: 3 }, beside)));
      expect(cover()).toContain('height: 20px;');
    });

    it('ignores what follows a box that floats with the panel in it', () => {
      measuredFoot(97);
      render(scroller(<><div style={{ ...COLUMN, position: 'absolute' }}>{flat()}</div>{control(0)}</>, {}));
      expect(cover()).toContain('height: 20px;');
    });

    it('covers less as the scroll brings the host control up to the foot, and never a negative height', () => {
      const { observed } = measuredFoot(97);
      render(flattened(control(200, { order: 3 })));
      expect(cover()).toContain('height: 20px;');
      for (const [under, covered] of [[9.7, 9], [-3, 0], [200, 20]] as const) {
        // Set without a mutation the hook could hear: only the scroll tells it.
        vi.spyOn(screen.getByTestId('control'), 'getBoundingClientRect').mockReturnValue({ left: 0, right: 300, top: 97 + under, height: 40 } as DOMRect);
        fireEvent.scroll(screen.getByTestId('host'));
        expect(cover()).toContain(`height: ${covered}px;`);
      }
      // Asked once each: a browser reports a box again every time it is asked, which would never end.
      expect(observed()).toEqual([foot(), screen.getByTestId('host')]);
    });

    it('uncovers a host control that appears after the foot later', async () => {
      const { observed } = measuredFoot(97);
      const view = render(flattened(null));
      expect(cover()).toContain('height: 20px;');
      expect(observed()).toEqual([foot(), screen.getByTestId('host')]);
      view.rerender(flattened(control(0, { order: 3 })));
      await waitFor(() => expect(cover()).toContain('height: 0px;'));
    });

    // The host changes its own node and the panel does not render again, so only the change itself can tell.
    it.each<[string, (node: HTMLElement) => void, (node: HTMLElement) => void]>([
      ['by its style', (node) => (node.style.display = 'none'), (node) => (node.style.display = '')],
      ['by its class', (node) => (node.className = 'closed'), (node) => (node.className = '')],
      ['by the hidden attribute', (node) => (node.hidden = true), (node) => (node.hidden = false)],
      ['by being added', (node) => node.remove(), (node) => screen.getByTestId('host').append(node)],
    ])('uncovers a host control shown later %s, in a box that keeps its size', async (_by, hide, show) => {
      measuredFoot(97);
      const node = document.createElement('button');
      node.dataset['under'] = '0';
      node.style.order = '3';
      render(flattened(<style>{'.closed { display: none }'}</style>));
      screen.getByTestId('host').append(node);
      hide(node);
      await waitFor(() => expect(cover()).toContain('height: 20px;'));
      await act(async () => {});
      show(node);
      await waitFor(() => expect(cover()).toContain('height: 0px;'));
    });

    it('stops watching the host when the panel goes away', () => {
      const { observed } = measuredFoot(97);
      const observe = vi.spyOn(MutationObserver.prototype, 'observe');
      const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
      const listen = vi.spyOn(HTMLElement.prototype, 'addEventListener');
      const unlisten = vi.spyOn(HTMLElement.prototype, 'removeEventListener');
      const view = render(flattened(null));
      const host = screen.getByTestId('host');
      const watching = observe.mock.contexts[observe.mock.calls.findIndex(([node]) => node === host)];
      expect(watching).toBeInstanceOf(MutationObserver);
      expect(disconnect.mock.contexts).not.toContain(watching);
      const heard = listen.mock.calls[listen.mock.contexts.findIndex((node, call) => node === host && listen.mock.calls[call]?.[0] === 'scroll')]?.[1];
      expect(heard).toBeTypeOf('function');
      view.unmount();
      expect(disconnect.mock.contexts).toContain(watching);
      expect(observed()).toEqual([]);
      expect(unlisten.mock.calls.filter((_call, at) => unlisten.mock.contexts[at] === host)).toContainEqual(['scroll', heard]);
    });
  });

  it('covers nothing under the foot when no scroller of the host is around it', () => {
    measuredFoot(97);
    render(split({ pinActions: true }));
    expect(declaredFor(foot())).toMatch(/::after \{[^}]*height: 0px;/u);
    expect(room(at('option-CASH'))).toBe('97px');
  });

  it('adds no rule without pinActions', () => {
    measuredFoot(97);
    render(inScroller({}));
    expect(declaredFor(root())).not.toMatch(/scroll-margin|overflow/u);
    expect(declaredFor(foot())).not.toMatch(/::after|sticky/u);
    expect(room(at('option-CASH'))).not.toMatch(/[1-9]/u);
  });
});

describe('TenderSplit pinned foot surface', () => {
  /** The foot wears, as layers, what the nodes around it really paint, over its own opaque paper. */
  const foot = (): HTMLElement => root().lastElementChild as HTMLElement;
  const worn = (): string => foot().style.backgroundImage;
  const own = (suffix = ''): string =>
    new RegExp(`(?:^|\\n| )\\.${[...foot().classList].at(-1)!}${suffix} \\{[^}]*\\}`, 'u').exec(declaredFor(foot()))?.[0] ?? '';
  const solid = (color: string): string => `linear-gradient(${color}, ${color})`;
  const LIFT = 'linear-gradient(rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.16))';
  const RAISED = 'rgb(18, 18, 18)';
  const INNER = 'rgb(30, 30, 30)';
  const raised = { backgroundColor: RAISED, backgroundImage: LIFT };
  const flat = { backgroundColor: INNER, backgroundImage: 'none' };
  const pinned = split({ pinActions: true });
  const inScroller = (inside: React.ReactNode): React.JSX.Element => <div style={{ overflowY: 'auto', paddingBottom: 20 }}>{inside}</div>;

  it('with nothing painted around it, keeps the paper of the theme, and its cover paints what it paints', () => {
    render(inScroller(pinned));
    expect(worn()).toBe('');
    expect(own()).toContain('background-image: var(--Paper-overlay, none)');
    expect(own('::after')).toContain('background-image: inherit');
    expect(own('::after')).toContain('background-color: inherit');
  });

  it.each([
    ['a raised Paper', <Paper key="a" style={raised}>{inScroller(pinned)}</Paper>, `${LIFT}, ${solid(RAISED)}`],
    ['a raised Paper whose lift is turned off', <Paper key="b" elevation={24} style={flat}>{inScroller(pinned)}</Paper>, solid(INNER)],
    ['an outlined Paper inside a raised one', <Paper key="c" style={raised}><Paper variant="outlined" style={flat}>{inScroller(pinned)}</Paper></Paper>, solid(INNER)],
    ['a raised Paper inside an outlined one', <Paper key="d" variant="outlined" style={flat}><Paper style={raised}>{inScroller(pinned)}</Paper></Paper>, `${LIFT}, ${solid(RAISED)}`],
    [
      'an outlined Paper inside a raised one inside an outlined one',
      <Paper key="e" variant="outlined" style={flat}><Paper style={raised}><Paper variant="outlined" style={flat}>{inScroller(pinned)}</Paper></Paper></Paper>,
      solid(INNER),
    ],
    [
      'a translucent box over a raised Paper',
      <Paper key="f" style={raised}><div style={{ backgroundColor: 'rgba(255, 0, 0, 0.1)' }}>{inScroller(pinned)}</div></Paper>,
      `${solid('rgba(255, 0, 0, 0.1)')}, ${LIFT}, ${solid(RAISED)}`,
    ],
  ])('wears the paint of %s', (_where, tree, expected) => {
    render(tree);
    expect(worn()).toBe(expected);
  });

  it('reads the surface again when the theme changes', () => {
    const themed = (paper: string): React.JSX.Element => (
      <ThemeProvider theme={createTheme({ palette: { background: { paper } } })}>
        <Paper variant="outlined">{inScroller(pinned)}</Paper>
      </ThemeProvider>
    );
    const { rerender } = render(themed('#ffffff'));
    expect(worn()).toBe(solid('rgb(255, 255, 255)'));
    rerender(themed('#101010'));
    expect(worn()).toBe(solid('rgb(16, 16, 16)'));
  });

  it('reads the surface again when a node around it is restyled with no render of the panel', async () => {
    render(
      <div data-testid="surface" style={raised}>
        {inScroller(pinned)}
      </div>,
    );
    act(() => {
      screen.getByTestId('surface').setAttribute('style', `background-color: ${INNER}`);
    });
    await waitFor(() => expect(worn()).toBe(solid(INNER)));
  });

  /** A surface painted by a stylesheet, repainted in it: no DOM node changes, as at the end of a transition. */
  const sheeted = (): ((color: string) => void) => {
    const style = document.head.appendChild(document.createElement('style'));
    style.textContent = `.sheeted { background-color: ${RAISED}; }`;
    return (color) => {
      (style.sheet!.cssRules[0] as CSSStyleRule).style.setProperty('background-color', color);
      forgetStyles();
    };
  };
  /** jsdom keeps a computed style until a node changes: change one nothing watches, out of the surface's line. */
  const forgetStyles = (): void => void document.body.appendChild(document.createElement('i')).remove();
  const dialogLike = (inside: React.ReactNode): React.JSX.Element => (
    <div data-testid="surface" className="sheeted">
      {inside}
    </div>
  );
  const fire = (on: Element, type: string, propertyName = 'background-color'): void => {
    const event = Object.assign(new Event(type, { bubbles: true }), { propertyName });
    act(() => void on.dispatchEvent(event));
  };
  const ENDINGS = ['transitionend', 'transitioncancel', 'animationend', 'animationcancel'];

  afterEach(() => {
    document.head.querySelectorAll('style:not([data-emotion]), link').forEach((node) => node.remove());
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(ENDINGS)('reads the surface again on %s of a node around it, with the page as the scroller', (type) => {
    const repaint = sheeted();
    render(dialogLike(pinned));
    repaint(INNER);
    expect(worn()).toBe(solid(RAISED));
    fire(screen.getByTestId('surface'), type);
    expect(worn()).toBe(solid(INNER));
  });

  it('reads it again when the surface is outside the scroller the foot sticks in', () => {
    const repaint = sheeted();
    render(dialogLike(inScroller(pinned)));
    repaint(INNER);
    fire(screen.getByTestId('surface'), 'transitionend');
    expect(worn()).toBe(solid(INNER));
  });

  it('reads nothing when what ends is not around the foot, or after the panel is gone', () => {
    const view = render(
      <>
        {dialogLike(pinned)}
        <p data-testid="aside">fora</p>
      </>,
    );
    const surface = screen.getByTestId('surface');
    const reads = vi.spyOn(window, 'getComputedStyle');
    for (const type of ENDINGS) fire(screen.getByTestId('aside'), type);
    expect(reads).not.toHaveBeenCalled();
    fire(surface, 'transitionend');
    expect(reads).toHaveBeenCalled();
    const removed = vi.spyOn(document, 'removeEventListener');
    view.unmount();
    for (const type of [...ENDINGS, 'transitionrun', 'load']) expect(removed).toHaveBeenCalledWith(type, expect.any(Function), true);
  });

  it('follows a background that is transitioning, frame by frame, and stops with it', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    try {
      const repaint = sheeted();
      render(dialogLike(pinned));
      const surface = screen.getByTestId('surface');
      let running = true;
      Object.assign(surface, {
        getAnimations: () => (running ? [{ transitionProperty: 'background-color', playState: 'running' }] : []),
      });
      fire(surface, 'transitionrun');
      repaint(INNER);
      act(() => void vi.advanceTimersToNextFrame());
      expect(worn()).toBe(solid(INNER));
      expect(vi.getTimerCount()).toBe(1);
      running = false;
      act(() => void vi.advanceTimersToNextFrame());
      expect(vi.getTimerCount()).toBe(0);
      fire(surface, 'transitionrun', 'opacity');
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  /** The surface reports a background transition until the returned call ends it. */
  const transitioning = (surface: HTMLElement): (() => void) => {
    const running = new Set([{ transitionProperty: 'background-color', playState: 'running' }]);
    Object.assign(surface, { getAnimations: () => [...running] });
    return () => running.clear();
  };

  it.each([
    ['the panel is mounted', null],
    ['the actions are pinned', split({})],
  ])('follows a background already transitioning when %s', (_when, before) => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    try {
      const repaint = sheeted();
      const { rerender } = render(dialogLike(before));
      const surface = screen.getByTestId('surface');
      const end = transitioning(surface);
      rerender(dialogLike(pinned));
      repaint(INNER);
      act(() => void vi.advanceTimersToNextFrame());
      expect(worn()).toBe(solid(INNER));
      fire(surface, 'transitionrun');
      expect(vi.getTimerCount()).toBe(1);
      end();
      act(() => void vi.advanceTimersToNextFrame());
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps following when the theme object is replaced while the background transitions', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    try {
      const repaint = sheeted();
      const themed = (): React.JSX.Element => <ThemeProvider theme={createTheme()}>{dialogLike(pinned)}</ThemeProvider>;
      const { rerender, unmount } = render(themed());
      const surface = screen.getByTestId('surface');
      transitioning(surface);
      fire(surface, 'transitionrun');
      rerender(themed());
      expect(vi.getTimerCount()).toBe(1);
      repaint(INNER);
      act(() => void vi.advanceTimersToNextFrame());
      expect(worn()).toBe(solid(INNER));
      expect(vi.getTimerCount()).toBe(1);
      unmount();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('reads the surface again when a stylesheet is added, or a linked one arrives', async () => {
    render(dialogLike(pinned));
    const style = Object.assign(document.createElement('style'), { textContent: `.sheeted { background-color: ${INNER} !important; }` });
    act(() => void document.head.appendChild(style));
    await waitFor(() => expect(worn()).toBe(solid(INNER)));
    const link = document.head.appendChild(document.createElement('link'));
    await act(async () => undefined);
    (style.sheet!.cssRules[0] as CSSStyleRule).style.setProperty('background-color', RAISED, 'important');
    forgetStyles();
    act(() => void link.dispatchEvent(new Event('load')));
    expect(worn()).toBe(solid(RAISED));
  });

  it('reads the surface again when the window is resized', () => {
    const repaint = sheeted();
    render(dialogLike(pinned));
    repaint(INNER);
    act(() => void window.dispatchEvent(new Event('resize')));
    expect(worn()).toBe(solid(INNER));
  });

  it('reads the surface again when the system colour scheme changes, until the panel is gone', () => {
    const listeners = new Set<() => void>();
    const matchMedia = vi.fn(() => ({
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
    }));
    vi.stubGlobal('matchMedia', matchMedia);
    const repaint = sheeted();
    const view = render(dialogLike(pinned));
    expect(matchMedia).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
    repaint(INNER);
    act(() => listeners.forEach((listener) => listener()));
    expect(worn()).toBe(solid(INNER));
    view.unmount();
    expect(listeners.size).toBe(0);
  });
});

describe('TenderSplit headingStacksBelow', () => {
  it('puts the glyph beside the name from 120px of card when the host names no width', () => {
    render(split({}));
    const css = declaredFor(heading('option-CASH'));
    expect(css).toMatch(/@container tender-card \(min-width: 120px\)/u);
  });

  it('switches at the width the host names, on a choice and on a picked card', () => {
    render(split({ headingStacksBelow: 160, initialPick: { tender: 'CASH' } }));
    for (const part of ['option-PIX', 'picked-CASH']) {
      const css = declaredFor(heading(part));
      expect(css).toMatch(/@container tender-card \(min-width: 160px\)/u);
      expect(css).not.toMatch(/min-width: 120px/u);
    }
  });
});

describe('TenderSplit initialPick', () => {
  it('picks the tender for the whole bill and focuses its amount, as a tap does', async () => {
    const onPicks = vi.fn();
    render(split({ initialPick: { tender: 'CASH' }, onPicks }));
    const amount = at('picked-CASH-amount') as HTMLInputElement;
    expect(amount.value).toBe('100,00');
    await waitFor(() => expect(document.activeElement).toBe(amount));
    expect(at('confirm').textContent).toBe(PT_BR_TENDER_SPLIT_COPY.confirm('R$\u00a0100,00'));
    expect(onPicks.mock.calls).toEqual([[[{ tender: 'CASH', typed: null }]]]);
  });

  it('reports the pick once: not again on a rerender, a new initialPick or under StrictMode', () => {
    const onPicks = vi.fn();
    const view = render(<StrictMode>{split({ initialPick: { tender: 'CASH' }, onPicks })}</StrictMode>);
    view.rerender(<StrictMode>{split({ initialPick: { tender: 'CASH' }, onPicks })}</StrictMode>);
    view.rerender(<StrictMode>{split({ initialPick: { tender: 'PIX' }, onPicks })}</StrictMode>);
    expect(onPicks).toHaveBeenCalledOnce();
    expect(shown('picked-PIX')).toBe(0);
  });

  it('picks nothing and reports nothing for a tender the host does not offer', () => {
    const onPicks = vi.fn();
    render(split({ tenders: PIX_ONLY, initialPick: { tender: 'CASH' }, onPicks }));
    expect(shown('picked-CASH')).toBe(0);
    expect(shown('picked-PIX')).toBe(0);
    expect(at('confirm').textContent).toBe(PT_BR_TENDER_SPLIT_COPY.pickFirst);
    expect(onPicks).not.toHaveBeenCalled();
  });

  it('drops the pick with its tender when the list changes under it, and reports nothing more', () => {
    const onPicks = vi.fn();
    const view = render(split({ initialPick: { tender: 'CASH' }, onPicks }));
    view.rerender(split({ tenders: PIX_ONLY, initialPick: { tender: 'CASH' }, onPicks }));
    expect(shown('picked-CASH')).toBe(0);
    expect(at('confirm').textContent).toBe(PT_BR_TENDER_SPLIT_COPY.pickFirst);
    expect(onPicks).toHaveBeenCalledOnce();
  });

  it('focuses the confirm instead when the host asks, and no amount', async () => {
    // The focus draws the button's ring, which settles after the render.
    await act(async () => void render(split({ initialPick: { tender: 'PIX', focus: 'confirm' } })));
    expect(at('picked-PIX-amount')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(at('confirm')));
  });

  it('tries the confirm once: one that opens later takes no focus', async () => {
    // A host that holds the picks and does not take the initial one.
    const view = render(split({ picks: [], initialPick: { tender: 'PIX', focus: 'confirm' } }));
    expect(at('option-PIX')).toBeTruthy();
    await act(async () => void view.rerender(split({ picks: [{ tender: 'PIX', typed: null }], initialPick: { tender: 'PIX', focus: 'confirm' } })));
    expect(at('picked-PIX-amount')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(document.body));
  });

  it('makes the same pick when the host holds the picks', async () => {
    const seen = vi.fn();
    function Host(): React.JSX.Element {
      const [picks, setPicks] = useState<TenderPick<Tender>[]>([]);
      return split({
        picks,
        onPicks: (next) => {
          seen(next);
          setPicks(next);
        },
        initialPick: { tender: 'CASH' },
      });
    }
    render(<Host />);
    await waitFor(() => expect(document.activeElement).toBe(at('picked-CASH-amount')));
    expect(seen.mock.calls).toEqual([[[{ tender: 'CASH', typed: null }]]]);
  });

  it.each(['amount', 'confirm'] as const)('leaves the picks a host already holds alone, with the focus asked on the %s', async (focus) => {
    const onPicks = vi.fn();
    const picks: TenderPick<Tender>[] = [{ tender: 'PIX', typed: '30,00' }];
    await act(async () => void render(<StrictMode>{split({ picks, onPicks, initialPick: { tender: 'CASH', focus } })}</StrictMode>));
    expect(shown('picked-CASH')).toBe(0);
    expect((at('picked-PIX-amount') as HTMLInputElement).value).toBe('30,00');
    expect(onPicks).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(document.body));
  });

  it('takes no focus when the pick the host already holds is the initial one', async () => {
    const onPicks = vi.fn();
    await act(async () => void render(split({ picks: [{ tender: 'PIX', typed: null }], onPicks, initialPick: { tender: 'PIX', focus: 'confirm' } })));
    expect((at('picked-PIX-amount') as HTMLInputElement).value).toBe('100,00');
    expect(onPicks).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(document.body));
  });

  it('picks nothing when the only pick the host holds is a tender no longer offered', async () => {
    const onPicks = vi.fn();
    await act(async () => void render(split({ tenders: PIX_ONLY, picks: [{ tender: 'CASH', typed: null }], onPicks, initialPick: { tender: 'PIX' } })));
    expect(shown('picked-PIX')).toBe(0);
    expect(at('confirm').textContent).toBe(PT_BR_TENDER_SPLIT_COPY.pickFirst);
    expect(onPicks).not.toHaveBeenCalled();
    await waitFor(() => expect(document.activeElement).toBe(document.body));
  });

  it('comes back as it was when a host that holds the picks mounts it again', async () => {
    const seen = vi.fn();
    function Host({ mount }: { mount: number }): React.JSX.Element {
      const [picks, setPicks] = useState<TenderPick<Tender>[]>([{ tender: 'PIX', typed: null }]);
      const panel = split({
        picks,
        onPicks: (next) => {
          seen(next);
          setPicks(next);
        },
        initialPick: { tender: 'CASH' },
      });
      return <Fragment key={mount}>{panel}</Fragment>;
    }
    const view = render(<Host mount={1} />);
    await act(async () => void view.rerender(<Host mount={2} />));
    expect(shown('picked-CASH')).toBe(0);
    expect((at('picked-PIX-amount') as HTMLInputElement).value).toBe('100,00');
    expect(seen).not.toHaveBeenCalled();
  });
});
