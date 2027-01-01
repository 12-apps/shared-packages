// @vitest-environment jsdom
/**
 * The row never answers a verify with something untrue (FUT-9769): a domain
 * taken down is not told it stays live when its verify is refused, and the
 * answer of an earlier Verificar ends once the row moves on by itself.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useLayoutEffect, type JSX } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { validateDomainsScreen, type TenantDomainItem, type TenantDomainRefusal, type TenantDomainsCopy } from '../domains/react';
import { DomainsScreenProvider } from '../domains/react/context';
import { DomainRow } from '../domains/react/row';
import { Card, DAY, HOUR, NOW, atNow, components, down, focusOn, iso, item, missing, packOf, settlingHost, watchScroll, type Props } from './domains-txt-fixtures';

beforeEach(atNow);
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const ROUTE_SAYS = '«route says no»';
const refused = (reason: 'plan' | 'rate', domain: TenantDomainItem): TenantDomainRefusal<TenantDomainItem>[] => [
  { key: domain.id, message: ROUTE_SAYS, input: { kind: 'verify', domain }, reason },
];
const refusalShown = () => screen.getByTestId('domains-error').textContent;

const DOWN_WORDS = ['takenDownVerifyRate', 'takenDownPlanNote'];
/** The pack of a host that did not write the two taken-down refusals. */
function withoutDownWords(): TenantDomainsCopy {
  const pack = packOf(true);
  const active = Object.fromEntries(Object.entries(pack.active!).filter(([key]) => !DOWN_WORDS.includes(key)));
  return { ...pack, active: active as unknown as TenantDomainsCopy['active'] };
}

describe('a refused verify of a domain taken down', () => {
  it.each([
    ['rate', '«takenDownVerifyRate»'],
    ['plan', '«takenDownPlanNote»'],
  ] as const)('refused by the %s: its own words', (reason, words) => {
    render(<Card domain={down()} errors={refused(reason, down())} />);
    expect(refusalShown()).toBe(words);
  });

  it.each(['rate', 'plan'] as const)("refused by the %s with no such words: the route's message, never the live row's", (reason) => {
    render(<Card copy={withoutDownWords()} domain={down()} errors={refused(reason, down())} />);
    expect(screen.getByTestId('domain-check-txt').dataset.state).toBe('down');
    expect(refusalShown()).toBe(ROUTE_SAYS);
  });

  it.each([
    ['rate', 'healthy', () => item(), '«verifyRate»'],
    ['plan', 'healthy', () => item(), '«planNote»'],
    ['rate', 'missing its record', () => missing(DAY), '«verifyRate»'],
    ['plan', 'missing its record', () => missing(DAY), '«planNote»'],
  ] as const)("refused by the %s on a live row, %s: today's words", (reason, _row, domain, words) => {
    render(<Card domain={domain()} errors={refused(reason, domain())} />);
    expect(refusalShown()).toBe(words);
  });

  it('a pack may leave the two words out, and one given wrong is refused, named', () => {
    const config = (copy: TenantDomainsCopy) => ({ copy: { locales: { 'x-test': copy }, defaultLocale: 'x-test' }, components });
    expect(() => validateDomainsScreen(config(withoutDownWords()))).not.toThrow();
    for (const key of ['takenDownVerifyRate', 'takenDownPlanNote']) {
      const wrong = { ...packOf(true), active: { ...packOf(true).active, [key]: () => 'a sentence' } };
      expect(() => validateDomainsScreen(config(wrong as unknown as TenantDomainsCopy))).toThrow(new RegExp(`active\\.${key}`));
    }
  });
});

/** One domain's row by itself, given what the card gives it: the answer, its end and the focus are the row's own. */
function Row({ domain = item(), copy = packOf(true), busy = false, disabled = false, errors = [], run = vi.fn() }: Props): JSX.Element {
  const [error] = errors;
  return (
    <DomainsScreenProvider value={{ copy, components }}>
      <DomainRow
        domain={domain}
        dnsTargets={['203.0.113.10']}
        disabled={disabled}
        busy={busy}
        refusal={error ? { kind: 'other', message: error.message, testId: 'domains-error', reason: error.reason, verify: true, onDismiss: vi.fn() } : null}
        platformAddress="app.example.org/acme"
        onVerify={(settled) => run({ kind: 'verify', domain, settled })}
        onPrincipal={vi.fn()}
        onRemove={async () => undefined}
      />
    </DomainsScreenProvider>
  );
}

const LATER = iso(NOW - HOUR);
/** Seen again, by another screen's verify or the sweep: the last-seen time moved. */
const seenAgain = () => item({ verifiedAt: LATER, txtMissingSince: null });
const shown = () =>
  ['domain-verify-txt', 'domain-verify-found', 'domain-verify-notfound'].flatMap((id) =>
    screen.queryAllByTestId(id).map((each) => each.dataset.answer ?? id),
  );

/** Verificar pressed on `tap`, answered `txt` after a re-read that reads `read`; then the row moves by `become`. */
function verified(txt: 'present' | 'absent' | 'unknown', tap: TenantDomainItem, read: TenantDomainItem) {
  const host = settlingHost({ txt });
  const props = (domain: TenantDomainItem): Props => ({ run: host.run, domain });
  const { rerender } = render(<Row {...props(tap)} />);
  const become = (domain: TenantDomainItem) => rerender(<Row {...props(domain)} />);
  fireEvent.click(screen.getByTestId('domain-verify'));
  rerender(<Row {...props(tap)} busy />);
  become(read);
  host.settle();
  return { become, settle: host.settle, rerender, props };
}

/** Each answer: the tap, the row its own re-read leaves, and the row once it moved on by itself. */
const ANSWERS = [
  ['firstMiss', 'absent', item(), missing(0), seenAgain()],
  ['stillMissing', 'absent', missing(2 * DAY), missing(2 * DAY), seenAgain()],
  ['stillMissing', 'absent', missing(2 * DAY), missing(2 * DAY), missing(0)],
  ['stillMissing', 'absent', missing(2 * DAY), missing(2 * DAY), down()],
  ['stillDown', 'absent', down(), down(), seenAgain()],
  ['domain-verify-found', 'present', down(), seenAgain(), missing(0, { verifiedAt: LATER })],
  ['domain-verify-found', 'present', missing(DAY), seenAgain(), missing(0, { verifiedAt: LATER })],
  ['unknown', 'unknown', item(), item(), missing(0)],
  ['unknown', 'unknown', missing(DAY), missing(DAY), seenAgain()],
  ['unknown', 'unknown', down(), down(), seenAgain()],
] as const;

describe("a verify's answer is told only while it agrees with the row", () => {
  it.each(ANSWERS)('%s (%s): shown after the re-read, over once the row moves on, and never back', (kind, txt, tap, read, moved) => {
    const { become } = verified(txt, tap, read);
    expect(shown()).toEqual([kind]);
    become({ ...read });
    expect(shown()).toEqual([kind]);
    become(moved);
    expect(shown()).toEqual([]);
    become(read);
    expect(shown()).toEqual([]);
  });

  it.each([
    ['firstMiss', 'absent', item(), missing(0), seenAgain()],
    ['domain-verify-found', 'present', missing(DAY), seenAgain(), missing(0, { verifiedAt: LATER })],
    ['domain-verify-found', 'present', down(), seenAgain(), missing(0, { verifiedAt: LATER })],
  ] as const)('%s (%s) landing before the row moved: told at once, kept as the row arrives, then over', (kind, txt, tap, arrives, moved) => {
    const { become } = verified(txt, tap, tap);
    expect(shown()).toEqual([kind]);
    become({ ...tap });
    expect(shown()).toEqual([kind]);
    become(arrives);
    expect(shown()).toEqual([kind]);
    become(moved);
    expect(shown()).toEqual([]);
  });

  // The row goes elsewhere than the answer leads to (a takedown, an undo): it was never that row, and it is over all the same.
  it.each([
    ['firstMiss', 'absent', item(), seenAgain()],
    ['firstMiss', 'absent', item(), down()],
    ['firstMiss', 'absent', item(), item({ status: 'PENDING', verifiedAt: null })],
    ['domain-verify-found', 'present', missing(DAY), down()],
    ['domain-verify-found', 'present', missing(DAY), missing(HOUR)],
    ['domain-verify-found', 'present', down(), missing(DAY)],
  ] as const)('%s (%s), and the row goes where it does not lead: over, and never back', (kind, txt, tap, elsewhere) => {
    const { become } = verified(txt, tap, tap);
    expect(shown()).toEqual([kind]);
    become(elsewhere);
    expect(shown()).toEqual([]);
    become(tap);
    expect(shown()).toEqual([]);
  });

  it('a first miss holds to the count it started: another date ends it', () => {
    const { become } = verified('absent', item(), missing(0));
    become(missing(HOUR));
    expect(shown()).toEqual([]);
  });

  it('the same count written another way is the same count', () => {
    const { become } = verified('absent', missing(2 * DAY), missing(2 * DAY));
    become(item({ txtMissingSince: iso(NOW - 2 * DAY).replace('.000Z', '+00:00') }));
    expect(shown()).toEqual(['stillMissing']);
  });

  it('the row moving before the answer is in: an answer for the old row is never told', () => {
    verified('absent', missing(2 * DAY), seenAgain());
    expect(shown()).toEqual([]);
  });

  it('the row moving while another write of it runs: over, also once that write is done', () => {
    const { become, rerender, props } = verified('absent', down(), down());
    rerender(<Row {...props(seenAgain())} busy />);
    become(down());
    expect(shown()).toEqual([]);
  });

  it('a miss told on a pending domain says nothing once that domain goes live by itself', () => {
    const pending = item({ status: 'PENDING', verifiedAt: null });
    const { become } = verified('absent', pending, item({ status: 'FAILED', verifiedAt: null }));
    become(seenAgain());
    expect(screen.getByTestId('domain-checks')).toBeTruthy();
    expect(shown()).toEqual([]);
  });

  it('a pending domain found by its own verify is told so once it is live', () => {
    const { become } = verified('present', item({ status: 'PENDING', verifiedAt: null }), item({ status: 'PENDING', verifiedAt: null }));
    become(seenAgain());
    expect(shown()).toEqual(['domain-verify-found']);
  });

  it('asking again after the end is answered again', () => {
    const { become, settle } = verified('absent', item(), missing(0));
    become(seenAgain());
    fireEvent.click(screen.getByTestId('domain-verify'));
    settle();
    expect(shown()).toEqual(['firstMiss']);
  });

  it('asking again tells nothing until the new answer is in, not the one that was closed', () => {
    const { settle } = verified('absent', down(), down());
    fireEvent.click(screen.getByTestId('domain-verify-txt-close'));
    fireEvent.click(screen.getByTestId('domain-verify'));
    expect(shown()).toEqual([]);
    settle();
    expect(shown()).toEqual(['stillDown']);
  });

  it('a late second word from the verify that ended says nothing', () => {
    const { become, settle } = verified('absent', item(), missing(0));
    become(seenAgain());
    settle();
    expect(shown()).toEqual([]);
  });
});

describe('what goes with the answer', () => {
  const txtCheck = () => within(screen.getByTestId('domain-checks')).getByTestId('domain-check-txt').textContent;

  // The last-seen time may stand: the host says the record is there, and the check must not say otherwise.
  it.each([
    ['left open', false],
    ['closed by the person', true],
  ])('the TXT check is found again once the count ends, its answer %s', (_how, close) => {
    const { become } = verified('absent', item(), missing(0));
    if (close) fireEvent.click(screen.getByTestId('domain-verify-txt-close'));
    become(item());
    expect(txtCheck()).toContain('«txtFound»');
    expect(txtCheck()).not.toContain('«txtNotFound»');
  });

  it.each(['domain-verify', 'domain-remove'])('the focus stays on %s when an answer ends by itself, and nothing scrolls', async (id) => {
    const scroll = watchScroll();
    try {
      const { become } = verified('absent', item(), missing(0));
      focusOn(screen.getByTestId(id));
      scroll.calls.length = 0;
      become(seenAgain());
      expect(shown()).toEqual([]);
      vi.useRealTimers();
      await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId(id)));
      expect(scroll.calls).toEqual([]);
    } finally {
      scroll.stop();
    }
  });

  // Its close goes with the answer: the keyboard must not be thrown to the top of the page.
  describe('the focus on the close of an answer that ends by itself', () => {
    /** Focused as a keyboard does, and told how: the move must not scroll. */
    function watchFocus() {
      const spy = vi.spyOn(HTMLElement.prototype, 'focus');
      return { moves: () => spy.mock.calls.map(([options], at) => [(spy.mock.contexts[at] as HTMLElement).dataset.testid, options]), stop: () => spy.mockRestore() };
    }
    /** The focus moves with the render: `waitFor` reads it at once, and a wrong one fails within its limit, on real timers. */
    async function focusIs(id: string) {
      vi.useRealTimers();
      await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId(id)));
      atNow();
    }
    const NO_SCROLL = { preventScroll: true };
    const withoutActive = (): TenantDomainsCopy => ({ ...packOf(true), active: undefined });

    it.each([
      ['a miss', 'domain-verify-txt-close', 'absent', item(), missing(0), seenAgain()],
      ['a try that could not ask', 'domain-verify-txt-close', 'unknown', item(), item(), missing(0)],
      ['a found record', 'domain-verify-found-close', 'present', missing(DAY), seenAgain(), missing(0, { verifiedAt: LATER })],
      ['a found record, and the domain is taken down', 'domain-verify-found-close', 'present', missing(DAY), missing(DAY), down()],
      ['a first miss, and the domain is taken down', 'domain-verify-txt-close', 'absent', item(), item(), down()],
      ['a miss, and the domain is pending again', 'domain-verify-txt-close', 'absent', down(), down(), item({ status: 'PENDING', verifiedAt: null })],
    ] as const)('%s: goes to Verificar, and nothing scrolls', async (_answer, close, txt, tap, read, moved) => {
      const scroll = watchScroll();
      const { become } = verified(txt, tap, read);
      focusOn(screen.getByTestId(close));
      scroll.calls.length = 0;
      const keyboard = watchFocus();
      try {
        become(moved);
        expect(shown()).toEqual([]);
        await focusIs('domain-verify');
        expect(keyboard.moves()).toEqual([['domain-verify', NO_SCROLL]]);
        expect(scroll.calls).toEqual([]);
      } finally {
        keyboard.stop();
        scroll.stop();
      }
    });

    it.each([
      ['held by the host', { disabled: true }],
      ['held by a write that runs on a pending row', { busy: true, domain: item({ status: 'PENDING', verifiedAt: null }) }],
      ['not drawn, its words gone', { copy: withoutActive() }],
    ] as const)('Verificar %s: goes to the row, whose next Tab is its first live control', async (_why, moved) => {
      const { rerender, props } = verified('absent', missing(2 * DAY), missing(2 * DAY));
      focusOn(screen.getByTestId('domain-verify-txt-close'));
      const keyboard = watchFocus();
      try {
        rerender(<Row {...props(seenAgain())} {...moved} />);
        expect(shown()).toEqual([]);
        await focusIs('domain-row');
        expect(keyboard.moves()).toEqual([['domain-row', NO_SCROLL]]);
      } finally {
        keyboard.stop();
      }
    });

    it('a refusal for too many tries taken away by the host: goes to Verificar, free again, and nothing scrolls', async () => {
      const domain = missing(2 * DAY);
      const { rerender } = render(<Row domain={domain} errors={refused('rate', domain)} />);
      focusOn(screen.getByTestId('domains-error-close'));
      const rateFocus = watchFocus();
      try {
        rerender(<Row domain={domain} />);
        expect(screen.queryAllByTestId('domains-error')).toHaveLength(0);
        await focusIs('domain-verify');
        expect(rateFocus.moves()).toEqual([['domain-verify', NO_SCROLL]]);
      } finally {
        rateFocus.stop();
      }
    });

    it('a not-found the row guessed, its host telling nothing, hidden by another write: goes to Verificar', async () => {
      const { rerender } = render(<Row />);
      fireEvent.click(screen.getByTestId('domain-verify'));
      rerender(<Row busy />);
      rerender(<Row />);
      focusOn(screen.getByTestId('domain-verify-notfound-close'));
      const guessFocus = watchFocus();
      try {
        rerender(<Row busy />);
        expect(shown()).toEqual([]);
        await focusIs('domain-verify');
        expect(guessFocus.moves()).toEqual([['domain-verify', NO_SCROLL]]);
      } finally {
        guessFocus.stop();
      }
    });

    it('another write of the live row hides the answer: Verificar, which can keep the focus while it says it is busy', async () => {
      const { rerender, props } = verified('absent', missing(2 * DAY), missing(2 * DAY));
      focusOn(screen.getByTestId('domain-verify-txt-close'));
      rerender(<Row {...props(missing(2 * DAY))} busy />);
      expect(shown()).toEqual([]);
      await focusIs('domain-verify');
    });

    it('a close the person left is not remembered: the focus stays where they went', async () => {
      const { become } = verified('absent', item(), missing(0));
      focusOn(screen.getByTestId('domain-verify-txt-close'));
      focusOn(screen.getByTestId('domain-remove'));
      become(seenAgain());
      await focusIs('domain-remove');
    });

    it('a row drawn again with the same answer owes no focus: the person goes on, and stays there when it ends', async () => {
      const { become } = verified('absent', item(), missing(0));
      focusOn(screen.getByTestId('domain-verify-txt-close'));
      become(missing(0));
      focusOn(screen.getByTestId('domain-remove'));
      become(seenAgain());
      await focusIs('domain-remove');
    });

    it('the warning that takes its place keeps the focus it took, and ends with none owed', async () => {
      const { rerender, props } = verified('absent', missing(2 * DAY), missing(2 * DAY));
      focusOn(screen.getByTestId('domain-verify-txt-close'));
      const domain = missing(2 * DAY);
      rerender(<Row {...props(domain)} errors={refused('rate', domain)} />);
      await focusIs('domains-error');
      focusOn(screen.getByTestId('domain-remove'));
      rerender(<Row {...props(domain)} />);
      await focusIs('domain-remove');
    });

    function closeByHand() {
      focusOn(screen.getByTestId('domain-verify-txt-close'));
      fireEvent.click(screen.getByTestId('domain-verify-txt-close'));
    }

    it('closed by the person: Verificar takes it, or the row while Verificar is held', async () => {
      const { rerender, props, settle } = verified('absent', missing(2 * DAY), missing(2 * DAY));
      const focuses = watchFocus();
      try {
        closeByHand();
        await focusIs('domain-verify');
        // The person moved it: the button may be brought into view.
        expect(focuses.moves().at(-1)).toEqual(['domain-verify', undefined]);
        fireEvent.click(screen.getByTestId('domain-verify'));
        settle();
        rerender(<Row {...props(missing(2 * DAY))} disabled />);
        closeByHand();
        await focusIs('domain-row');
      } finally {
        focuses.stop();
      }
    });
  });

  it('is gone in the very paint that moves the row: no flash of the old answer', () => {
    const painted: string[][] = [];
    function Watched(props: Props): JSX.Element {
      useLayoutEffect(() => {
        painted.push(shown());
      });
      return <Row {...props} />;
    }
    const { run, settle } = settlingHost({ txt: 'absent' });
    const { rerender } = render(<Watched run={run} domain={down()} />);
    fireEvent.click(screen.getByTestId('domain-verify'));
    settle();
    expect(shown()).toEqual(['stillDown']);
    painted.length = 0;
    rerender(<Watched run={run} domain={seenAgain()} />);
    expect(painted).toEqual([[]]);
  });
});
