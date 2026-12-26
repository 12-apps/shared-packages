// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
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
  /** The foot as the browser would measure it, since jsdom lays nothing out. Like the browser's, an observer hears only of what it observes. */
  function measuredFoot(first: number): { resize: (height: number) => void; observed: () => Element[] } {
    const size = { height: first };
    const observers = new Map<() => void, Set<Element>>();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return { height: declaredFor(this).includes('position: sticky') ? size.height : 0 } as DOMRect;
    });
    vi.stubGlobal(
      'ResizeObserver',
      class {
        private readonly elements = new Set<Element>();
        constructor(measure: () => void) {
          observers.set(measure, this.elements);
        }
        observe(element: Element): void {
          this.elements.add(element);
        }
        disconnect(): void {
          this.elements.clear();
        }
      },
    );
    return {
      resize: (height) => {
        size.height = height;
        act(() => observers.forEach((elements, measure) => (elements.size > 0 ? measure() : undefined)));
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

  describe('in a panel the host flattens into its own box', () => {
    const flattened = (after: React.ReactNode, gap?: number): React.JSX.Element => (
      <div data-testid="host" style={{ overflowY: 'auto', paddingBottom: 20, display: 'flex', flexDirection: 'column' }}>
        <style>{gap === undefined ? '' : `[data-testid="host"] { row-gap: ${gap}px }`}</style>
        <style>{'[data-testid="tender-split"] { display: contents } [data-testid="tender-split"] > :last-child { order: 2 }'}</style>
        {split({ pinActions: true })}
        {after}
      </div>
    );

    it('covers the padding when the foot is drawn last, whatever comes after the panel in the DOM', () => {
      measuredFoot(97);
      render(flattened(<button type="button" style={{ order: 1 }}>Gaveta 1</button>));
      expect(cover()).toContain('height: 20px;');
    });

    it.each([2, 3])('leaves a host control drawn after the foot uncovered (order %i), and the content its room', (order) => {
      measuredFoot(97);
      render(flattened(<button type="button" style={{ order }}>Gaveta 1</button>));
      expect(cover()).toContain('height: 0px;');
      expect(room(at('option-CASH'))).toBe('117px');
    });

    it.each([[16, 16], [32, 20]])('covers no more than the gap before that control (%ipx gap, %ipx covered)', (gap, covered) => {
      measuredFoot(97);
      render(flattened(<button type="button" style={{ order: 3 }}>Gaveta 1</button>, gap));
      expect(cover()).toContain(`height: ${covered}px;`);
    });

    it.each([{ display: 'none' }, { position: 'fixed' as const }])('ignores a host node that takes no room after the foot (%o)', (style) => {
      measuredFoot(97);
      render(flattened(<div style={{ order: 3, ...style }}>Gaveta 1</div>));
      expect(cover()).toContain('height: 20px;');
    });

    it('uncovers a host control that appears after the foot later', async () => {
      const { observed } = measuredFoot(97);
      const view = render(flattened(null));
      expect(cover()).toContain('height: 20px;');
      expect(observed()).toEqual([foot(), screen.getByTestId('host')]);
      view.rerender(flattened(<button type="button" style={{ order: 3 }}>Gaveta 1</button>));
      await waitFor(() => expect(cover()).toContain('height: 0px;'));
    });

    it('stops watching the host box when the panel goes away', () => {
      measuredFoot(97);
      const observe = vi.spyOn(MutationObserver.prototype, 'observe');
      const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
      const view = render(flattened(null));
      const watching = observe.mock.contexts[observe.mock.calls.findIndex(([node]) => node === screen.getByTestId('host'))];
      expect(watching).toBeInstanceOf(MutationObserver);
      expect(disconnect.mock.contexts).not.toContain(watching);
      view.unmount();
      expect(disconnect.mock.contexts).toContain(watching);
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
