// @vitest-environment jsdom
/**
 * The rules behind a verify's answer (FUT-9769), each asked directly: what the
 * host's word means for the row that was tapped, which row an answer speaks of,
 * and when `useReVerifyFound` calls it over.
 */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { sameTxtRow, txtAnswerOf, txtRowOf, txtRowTold, type TxtAnswer, type TxtRow } from '../domains/react/txt';
import { useReVerifyFound } from '../domains/react/verify-answer';
import type { TenantDomainItem } from '../domains/react';
import { DAY, NOW, down, iso, item, missing } from './domains-txt-fixtures';

afterEach(cleanup);

/** Seven days after a record missing for two of them at NOW. */
const UNTIL = iso(NOW + 5 * DAY);
const SEEN_AT = item().verifiedAt;
const SEEN: TxtRow = { kind: 'seen', until: null, seenAt: SEEN_AT };
const SEEN_AGAIN: TxtRow = { ...SEEN, seenAt: iso(NOW) };
const MISSING: TxtRow = { kind: 'missing', until: UNTIL, seenAt: SEEN_AT };
const DOWN: TxtRow = { kind: 'down', until: null, seenAt: SEEN_AT };
const OTHER: TxtRow = { kind: 'other', until: null, seenAt: null };

describe('the row an answer is read against', () => {
  it.each([
    ['a live row', item(), SEEN],
    ['one missing its record, with the date it goes down', missing(2 * DAY), MISSING],
    ['one taken down', down(), DOWN],
    ['a pending one', item({ status: 'PENDING', verifiedAt: null }), OTHER],
  ] as const)('%s', (_name, domain, row) => {
    expect(txtRowOf(domain)).toEqual(row);
  });

  it('is the same row only with the same state and the same date', () => {
    expect(sameTxtRow(MISSING, { ...MISSING })).toBe(true);
    expect(sameTxtRow(MISSING, { ...MISSING, until: iso(NOW) })).toBe(false);
    expect(sameTxtRow(SEEN, DOWN)).toBe(false);
    expect(sameTxtRow(SEEN, SEEN_AGAIN)).toBe(true);
  });
});

describe('what the host saw, told for the row at the tap', () => {
  it.each([
    ['present', DOWN, { kind: 'found' }],
    ['unknown', DOWN, { kind: 'unknown' }],
    ['absent', DOWN, { kind: 'stillDown' }],
    ['absent', MISSING, { kind: 'stillMissing', until: UNTIL }],
    ['absent', SEEN, { kind: 'firstMiss' }],
    ['absent', OTHER, { kind: 'firstMiss' }],
  ] as const)('%s on %o: %o', (txt, tap, answer) => {
    expect(txtAnswerOf(txt, tap)).toEqual(answer);
  });
});

/**
 * Every answer a row can be given at its tap, against every row that can come
 * next: told while the row is still the tapped one, or the one the answer leads
 * to, and over on any other.
 */
describe('an answer, the row at its tap, and the row that comes next', () => {
  const OTHER_DATE: TxtRow = { ...MISSING, until: iso(NOW + DAY) };
  const ROWS = { seen: SEEN, 'seen again': SEEN_AGAIN, missing: MISSING, 'missing, another date': OTHER_DATE, down: DOWN, other: OTHER };
  type Name = keyof typeof ROWS;
  /** The rows each answer is told on. `txtAnswerOf` gives no other answer for the tap. */
  const TOLD: [TxtAnswer['kind'], 'present' | 'absent' | 'unknown', Name, Name[]][] = [
    ['found', 'present', 'seen', ['seen', 'seen again']],
    ['found', 'present', 'missing', ['missing', 'seen', 'seen again']],
    ['found', 'present', 'down', ['down', 'seen', 'seen again']],
    ['found', 'present', 'other', ['other', 'seen', 'seen again']],
    ['firstMiss', 'absent', 'seen', ['seen', 'missing', 'missing, another date']],
    ['firstMiss', 'absent', 'other', ['other']],
    ['stillMissing', 'absent', 'missing', ['missing']],
    ['stillDown', 'absent', 'down', ['down']],
    ['unknown', 'unknown', 'seen', ['seen', 'seen again']],
    ['unknown', 'unknown', 'missing', ['missing']],
    ['unknown', 'unknown', 'down', ['down']],
    ['unknown', 'unknown', 'other', ['other']],
  ];
  const CASES = TOLD.flatMap(([kind, txt, tap, on]) =>
    (Object.keys(ROWS) as Name[]).map((next) => [kind, tap, next, on.includes(next) ? 'told' : 'over', txt] as const),
  );

  it.each(CASES)('%s, tapped on %s, then %s: %s', (kind, tap, next, outcome, txt) => {
    const answer = txtAnswerOf(txt, ROWS[tap]);
    expect(answer.kind).toBe(kind);
    const speaksOf = txtRowTold(answer, ROWS[tap], ROWS[next]);
    expect(speaksOf === null || sameTxtRow(speaksOf, ROWS[next]) ? 'told' : 'over').toBe(outcome);
  });

  it('waits, speaking of no row yet, only while the row is still the tapped one', () => {
    // Its last-seen time alone moves first: found stays true, and waits for the count to end.
    expect(txtRowTold({ kind: 'found' }, MISSING, { ...MISSING, seenAt: iso(NOW) })).toBeNull();
    expect(txtRowTold({ kind: 'found' }, DOWN, DOWN)).toBeNull();
    expect(txtRowTold({ kind: 'firstMiss' }, SEEN, SEEN)).toBeNull();
    expect(txtRowTold({ kind: 'found' }, MISSING, SEEN)).toEqual(SEEN);
    expect(txtRowTold({ kind: 'firstMiss' }, SEEN, MISSING)).toEqual(MISSING);
  });
});

describe('useReVerifyFound', () => {
  interface At {
    domain: TenantDomainItem;
    busy?: boolean;
  }
  const hook = (domain: TenantDomainItem) => {
    const view = renderHook(({ domain: at, busy = false }: At) => useReVerifyFound(at, busy, false), { initialProps: { domain } });
    const ask = () => {
      const settles: ReturnType<typeof view.result.current.ask>[] = [];
      act(() => {
        settles.push(view.result.current.ask());
      });
      return (txt: 'present' | 'absent' | 'unknown') => act(() => settles[0]!({ txt }));
    };
    const told = () => view.result.current.told?.kind ?? null;
    return { ...view, ask, told };
  };

  it('tells the answer, then ends it with its missing record once the row moves on, for good', () => {
    const { ask, told, result, rerender } = hook(item());
    ask()('absent');
    expect([told(), result.current.notFound, result.current.missing]).toEqual(['firstMiss', true, true]);
    rerender({ domain: missing(0) });
    expect(told()).toBe('firstMiss');
    // The last-seen time stands: only the end of the count says the record is back.
    rerender({ domain: item() });
    expect([told(), result.current.notFound, result.current.missing]).toEqual([null, false, false]);
    rerender({ domain: missing(0) });
    expect(told()).toBeNull();
  });

  it('a new ask tells nothing until its own answer is in, whatever an earlier one says late', () => {
    const { ask, told } = hook(down());
    const first = ask();
    first('absent');
    expect(told()).toBe('stillDown');
    const second = ask();
    expect(told()).toBeNull();
    first('absent');
    expect(told()).toBeNull();
    second('unknown');
    expect(told()).toBe('unknown');
  });

  it('a closed answer is told no more, its missing record still is', () => {
    const { ask, told, result } = hook(item());
    ask()('absent');
    act(() => result.current.close());
    expect([told(), result.current.missing]).toEqual([null, true]);
  });

  it("the person's close owes the focus back", () => {
    const { result } = hook(item());
    expect(result.current.focusBack.current).toBeNull();
    result.current.handBack();
    expect(result.current.focusBack.current).toBe('closed');
  });
});
