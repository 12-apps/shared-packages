// @vitest-environment jsdom
/**
 * `streetSearch: 'onRequest'`: nothing runs while the form is filled; a
 * button under the field opens the step (a bottom sheet with `isPhone`, an inline
 * panel without), the search runs on Buscar or Enter, and a pick, an
 * automatic pick or "no postal code" closes it.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { LookupResult, StreetSearchResult } from '../../core/types';
import { requiredBlockTestIds } from '../required-block';
import { searchStepTestIds } from '../search-step';
import { SETTLE_MS } from '../use-street-search';
import { PREFIX, WORDS as WORDS_LOOKUP, value } from './harness';
import { DOOR, STAFF, STEP, StaffForm, candidate, deferred, flush, found, settle, type Search } from './staff-harness';

const WORDS = { ...STAFF, ...STEP };
const step = (): ReturnType<typeof searchStepTestIds> => searchStepTestIds(PREFIX);
const block = (): ReturnType<typeof requiredBlockTestIds> => requiredBlockTestIds(PREFIX);
const line = (): string | null => screen.queryByTestId(block().line)?.textContent ?? null;
const stepLine = (): string | null => screen.queryByTestId(step().line)?.textContent ?? null;
const input = (id: string): HTMLInputElement => screen.getByTestId(id) as HTMLInputElement;

/** Sets the cursor where a person had it before they asked. */
function putCursorOn(element: HTMLElement): void {
  act(() => {
    // eslint-disable-next-line test-flakiness/no-focus-check, test-flakiness/await-async-events -- a setup call, not a check; focus() is synchronous.
    element.focus();
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
});
afterEach(() => {
  vi.useRealTimers();
});

const answering = (answer: StreetSearchResult): Search => vi.fn(async () => answer);
const two = found([candidate('01310100', 'Rua Sete', 'até 500'), candidate('01310200', 'Rua Sete', 'de 501 ao fim')]);

function form(search: Search, isPhone: boolean, extra: Partial<Parameters<typeof StaffForm>[0]> = {}): void {
  render(<StaffForm initial={DOOR} search={search} streetSearch="onRequest" words={WORDS} isPhone={isPhone} {...extra} />);
}

async function open(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId(step().trigger));
  });
  await flush();
}

async function ask(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId(step().search));
  });
  await flush();
}

describe.each([
  ['an inline panel', false],
  ['a bottom sheet', true],
])('the step as %s', (_name, isPhone) => {
  it('runs nothing by itself and draws no step until asked', async () => {
    const search = answering(two);
    form(search, isPhone);
    await act(async () => {
      vi.advanceTimersByTime(SETTLE_MS * 3);
    });
    await flush();
    expect(search).not.toHaveBeenCalled();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- waitFor hangs under vitest fake timers; the unmount is synchronous after flush().
    expect(screen.queryByTestId(step().step)).toBeNull();
    expect(screen.queryAllByTestId(block().candidates)).toHaveLength(0);
    expect(screen.getByTestId(step().trigger).textContent).toBe(STEP.dontKnowPostalCode);
  });

  it('opens with the street and town of the form and the cursor on the street', async () => {
    form(answering(two), isPhone);
    await open();
    expect(screen.getByTestId(step().step)).toBeTruthy();
    expect(screen.getByText(STEP.searchTitle)).toBeTruthy();
    expect(input(step().street).value).toBe('Rua Sete');
    expect(input(step().town).value).toBe('São Paulo');
    // eslint-disable-next-line test-flakiness/no-focus-check -- the cursor is set by an effect that has run by the time flush() returns; read synchronously.
    expect(document.activeElement).toBe(input(step().street));
  });

  it('closes with the close button, and the form is unchanged', async () => {
    form(answering(two), isPhone);
    await open();
    fireEvent.change(input(step().street), { target: { value: 'Rua Outra' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: STEP.close }));
    });
    await flush();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- waitFor hangs under vitest fake timers; the unmount is synchronous after flush().
    expect(screen.queryByTestId(step().step)).toBeNull();
    expect(value('street')).toBe('Rua Sete');
    expect(value('postal-code')).toBe('');
  });

  it('searches on the button and on Enter in either input, with the town only with its state', async () => {
    const search = answering(two);
    form(search, isPhone);
    await open();
    await ask();
    expect(search).toHaveBeenLastCalledWith({ street: 'Rua Sete', city: 'São Paulo', state: 'SP' });
    await act(async () => {
      fireEvent.keyDown(input(step().street), { key: 'Enter' });
    });
    await flush();
    expect(search).toHaveBeenCalledTimes(2);
    fireEvent.change(input(step().town), { target: { value: 'Santos' } });
    await act(async () => {
      fireEvent.keyDown(input(step().town), { key: 'Enter' });
    });
    await flush();
    expect(search).toHaveBeenLastCalledWith({ street: 'Rua Sete', city: 'Santos', state: 'SP' });
  });

  it('asks nothing for a street under three characters', async () => {
    const search = answering(two);
    form(search, isPhone);
    await open();
    fireEvent.change(input(step().street), { target: { value: 'Ru' } });
    await act(async () => {
      fireEvent.keyDown(input(step().street), { key: 'Enter' });
    });
    await flush();
    expect(search).not.toHaveBeenCalled();
    expect((screen.getByTestId(step().search) as HTMLButtonElement).disabled).toBe(true);
  });

  it('says it is searching, then lists several results in the candidate line format', async () => {
    const answer = deferred();
    form(vi.fn(() => answer.promise), isPhone);
    await open();
    await ask();
    expect(stepLine()).toBe(STAFF.searching);
    answer.resolve(two);
    await flush();
    expect(stepLine()).toBeNull();
    const pick = screen.getByTestId(block().pick('01310100'));
    expect(pick.getAttribute('aria-label')).toBe('01310-100 · Rua Sete (até 500) · Jardim Novo · São Paulo/SP');
    expect(value('postal-code')).toBe('');
  });

  it('fills the code, street, neighbourhood, town and state on a pick, closes, says so and moves to the number', async () => {
    const onFocusNumber = vi.fn();
    const answer = found([
      { ...candidate('01310100', 'Rua Augusta'), neighborhood: 'Consolação', city: 'Santos', state: 'SP' },
      candidate('01310200', 'Rua Augusta'),
    ]);
    form(answering(answer), isPhone, { onFocusNumber });
    await open();
    await ask();
    await act(async () => {
      fireEvent.click(screen.getByTestId(block().pick('01310100')));
    });
    await flush();
    await act(async () => {
      vi.advanceTimersByTime(50);
    });
    expect(value('postal-code')).toBe('01310-100');
    expect(value('street')).toBe('Rua Augusta');
    expect(value('neighborhood')).toBe('Consolação');
    expect(value('city')).toBe('Santos');
    expect(value('state')).toBe('SP');
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- waitFor hangs under vitest fake timers; the unmount is synchronous after flush().
    expect(screen.queryByTestId(step().step)).toBeNull();
    expect(line()).toBe(STEP.filledFromStreet);
    expect(onFocusNumber).toHaveBeenCalled();
  });

  it('takes one result without a list', async () => {
    form(answering(found([candidate('01310100')])), isPhone);
    await open();
    await ask();
    expect(screen.queryAllByTestId(block().candidates)).toHaveLength(0);
    expect(value('postal-code')).toBe('01310-100');
    expect(line()).toBe(STEP.filledFromStreet);
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- waitFor hangs under vitest fake timers; the unmount is synchronous after flush().
    expect(screen.queryByTestId(step().step)).toBeNull();
  });

  it('fills what it can when the form has no neighbourhood', async () => {
    const answer = found([{ ...candidate('01310100', 'Rua Augusta'), neighborhood: 'Consolação', city: 'Santos', state: 'RJ' }]);
    form(answering(answer), isPhone, { initial: { ...DOOR, neighborhood: '' }, omit: ['neighborhood'] });
    await open();
    await ask();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- the form never drew the field: a plain absence, nothing was removed.
    expect(screen.queryByTestId(`${PREFIX}-neighborhood`)).toBeNull();
    expect(value('postal-code')).toBe('01310-100');
    expect(value('street')).toBe('Rua Augusta');
    expect(value('city')).toBe('Santos');
    expect(value('state')).toBe('RJ');
    expect(stepLine()).toBeNull();
  });

  it('says nothing was found, and stays open with "no postal code"', async () => {
    const report = vi.fn();
    form(answering(found([])), isPhone, { report });
    await open();
    await ask();
    expect(stepLine()).toBe(STEP.none);
    expect(screen.getByTestId(step().noPostalCode).textContent).toBe(STAFF.noPostalCode);
    expect(report).not.toHaveBeenCalled();
  });

  it('says a failed search failed, reports it once at error, and stays open', async () => {
    const report = vi.fn();
    form(vi.fn(async () => ({ status: 'failed', reason: 'http', city: null, state: null }) as StreetSearchResult), isPhone, { report });
    await open();
    await ask();
    expect(stepLine()).toBe(STAFF.searchFailed);
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0]?.[1]).toMatchObject({ level: 'error', operation: 'searchByStreet', reason: 'http' });
    expect(screen.getByTestId(step().noPostalCode)).toBeTruthy();
  });

  it('announces a failed search from one polite live region, and no other', async () => {
    form(vi.fn(async () => Promise.reject(new Error('down'))), isPhone);
    await open();
    await ask();
    expect(screen.getByTestId(step().line).closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
    expect(screen.getByTestId(step().step).querySelectorAll('[aria-live], [role="status"], [role="alert"]')).toHaveLength(1);
  });

  it('keeps one polite live region for every other line too', async () => {
    form(answering({ status: 'found', candidates: [], city: null, state: null } as unknown as StreetSearchResult), isPhone);
    await open();
    expect(screen.getByTestId(step().step).querySelectorAll('[aria-live], [role="status"], [role="alert"]')).toHaveLength(1);
    await ask();
    expect(screen.getByTestId(step().step).querySelectorAll('[aria-live], [role="status"], [role="alert"]')).toHaveLength(1);
  });

  it('leaves the trigger disabled with the field: a click opens no step and searches nothing', async () => {
    const search = answering(two);
    form(search, isPhone, { disabled: true });
    const trigger = screen.getByTestId(step().trigger) as HTMLButtonElement;
    expect(trigger.disabled).toBe(true);
    await act(async () => {
      fireEvent.click(trigger);
    });
    await flush();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- waitFor hangs under vitest fake timers; absence is synchronous after flush().
    expect(screen.queryByTestId(step().step)).toBeNull();
    expect(search).not.toHaveBeenCalled();
  });

  it('reports a search that throws once', async () => {
    const report = vi.fn();
    form(vi.fn(async () => Promise.reject(new Error('down'))), isPhone, { report });
    await open();
    await ask();
    expect(stepLine()).toBe(STAFF.searchFailed);
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('says a refused search was limited, and reports nothing', async () => {
    const report = vi.fn();
    form(answering({ status: 'failed', reason: 'limited', city: null, state: null }), isPhone, { report });
    await open();
    await ask();
    expect(stepLine()).toBe(STAFF.limited);
    expect(report).not.toHaveBeenCalled();
    expect(screen.getByTestId(step().noPostalCode)).toBeTruthy();
  });

  it('keeps a failed search apart from the code lookup line', async () => {
    form(vi.fn(async () => Promise.reject(new Error('down'))), isPhone);
    await open();
    await ask();
    expect(stepLine()).toBe(STAFF.searchFailed);
  });

  it('shows a failed code lookup in its own words, never the failed search\'s', async () => {
    const lookup = vi.fn(async (): Promise<LookupResult> => ({ status: 'failed', reason: 'timeout' }));
    form(vi.fn(async () => Promise.reject(new Error('down'))), isPhone, { lookup });
    await open();
    await ask();
    expect(stepLine()).toBe(STAFF.searchFailed);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: STEP.close }));
    });
    await flush();
    fireEvent.change(input('place-postal-code'), { target: { value: '01310-100' } });
    await settle();
    expect(lookup).toHaveBeenCalled();
    expect(screen.getByTestId(`${PREFIX}-postal-code-failed`).textContent).toBe(WORDS_LOOKUP.failed);
    expect(WORDS_LOOKUP.failed).not.toBe(STAFF.searchFailed);
  });

  it('"no postal code" clears and disables the code, closes, and the button gives it back empty with the cursor on it', async () => {
    form(answering(two), isPhone, { initial: { ...DOOR, postalCode: '' } });
    await open();
    await act(async () => {
      fireEvent.click(screen.getByTestId(step().noPostalCode));
    });
    await flush();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- waitFor hangs under vitest fake timers; the unmount is synchronous after flush().
    expect(screen.queryByTestId(step().step)).toBeNull();
    expect(input('place-postal-code').disabled).toBe(true);
    expect(value('postal-code')).toBe('');
    expect(line()).toBe(STEP.noPostalCodeOn);
    expect(screen.getByTestId(step().trigger).textContent).toBe(STEP.typePostalCode);
    await act(async () => {
      fireEvent.click(screen.getByTestId(step().trigger));
    });
    await flush();
    expect(input('place-postal-code').disabled).toBe(false);
    expect(value('postal-code')).toBe('');
    // eslint-disable-next-line test-flakiness/no-focus-check -- the cursor is set by an effect that has run by the time flush() returns; read synchronously.
    expect(document.activeElement).toBe(input('place-postal-code'));
    expect(line()).toBe(STAFF.help);
    expect(screen.getByTestId(step().trigger).textContent).toBe(STEP.dontKnowPostalCode);
  });

  it('carries the host marks on the rows and on "no postal code"', async () => {
    form(answering(two), isPhone, { marks: { 'data-stop': 'address' } });
    await open();
    await ask();
    expect(screen.getByTestId(block().pick('01310100')).getAttribute('data-stop')).toBe('address');
    expect(screen.getByTestId(step().noPostalCode).getAttribute('data-stop')).toBe('address');
  });

  it('draws no "no postal code" when the host does not allow it', async () => {
    form(answering(two), isPhone, { allowNoPostalCode: false });
    await open();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- waitFor hangs under vitest fake timers; the unmount is synchronous after flush().
    expect(screen.queryByTestId(step().noPostalCode)).toBeNull();
  });

  it('drops an answer that arrives after the step closed', async () => {
    const answer = deferred();
    form(vi.fn(() => answer.promise), isPhone);
    await open();
    await ask();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: STEP.close }));
    });
    answer.resolve(found([candidate('01310100')]));
    await flush();
    expect(value('postal-code')).toBe('');
  });
});

describe('the step as a sheet and as a panel', () => {
  it('is a dialog named by its title on a phone, and not one on a computer', async () => {
    form(answering(two), true);
    await open();
    expect(screen.getByRole('dialog', { name: STEP.searchTitle })).toBeTruthy();
  });

  it('draws the panel inside the form on a computer', async () => {
    form(answering(two), false);
    await open();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- waitFor hangs under vitest fake timers; the unmount is synchronous after flush().
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId(step().step).closest('form')).not.toBeNull();
  });
});

describe('the field when the code is not required', () => {
  it('draws the trigger and no help line, and the step still fills the code', async () => {
    form(answering(found([candidate('01310100')])), false, { required: false });
    expect(line()).toBeNull();
    expect(screen.getByTestId(step().trigger)).toBeTruthy();
    await open();
    await ask();
    expect(value('postal-code')).toBe('01310-100');
    expect(line()).toBe(STEP.filledFromStreet);
  });
});

describe('the field without the step', () => {
  it('draws no trigger with streetSearch absent or auto', () => {
    render(<StaffForm initial={DOOR} search={answering(two)} words={WORDS} />);
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- waitFor hangs under vitest fake timers; the unmount is synchronous after flush().
    expect(screen.queryByTestId(step().trigger)).toBeNull();
  });

  it('draws no trigger without a street search', () => {
    render(<StaffForm initial={DOOR} streetSearch="onRequest" words={WORDS} />);
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- waitFor hangs under vitest fake timers; the unmount is synchronous after flush().
    expect(screen.queryByTestId(step().trigger)).toBeNull();
  });
});

describe('the step when the answer is late', () => {
  it('drops an answer that lands after a code was typed, and keeps the typed code', async () => {
    const answer = deferred();
    const onFocusNumber = vi.fn();
    form(vi.fn(() => answer.promise), false, { onFocusNumber });
    await open();
    await ask();
    fireEvent.change(input('place-postal-code'), { target: { value: '22222-222' } });
    answer.resolve(found([candidate('01310100')]));
    await flush();
    expect(value('postal-code')).toBe('22222-222');
    expect(value('street')).toBe('Rua Sete');
    expect(onFocusNumber).not.toHaveBeenCalled();
    expect(stepLine()).toBeNull();
    expect(input(step().search).disabled).toBe(false);
  });

  it('drops an answer that lands after the field is gone', async () => {
    const answer = deferred();
    const onFocusNumber = vi.fn();
    const report = vi.fn();
    const view = render(
      <StaffForm initial={DOOR} search={vi.fn(() => answer.promise)} report={report} streetSearch="onRequest" words={WORDS} onFocusNumber={onFocusNumber} />,
    );
    await open();
    await ask();
    view.unmount();
    answer.resolve(found([candidate('01310100')]));
    await flush();
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(onFocusNumber).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();
  });
});

describe('the cursor and Escape', () => {
  it('goes back to the trigger when the inline panel is closed, by the button or Escape', async () => {
    form(answering(two), false);
    await open();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: STEP.close }));
    });
    await flush();
    // eslint-disable-next-line test-flakiness/no-focus-check -- the cursor is set by an effect that has run by the time flush() returns; read synchronously.
    expect(document.activeElement).toBe(screen.getByTestId(step().trigger));
    await open();
    await act(async () => {
      fireEvent.keyDown(input(step().street), { key: 'Escape' });
    });
    await flush();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- waitFor hangs under vitest fake timers; the unmount is synchronous after flush().
    expect(screen.queryByTestId(step().step)).toBeNull();
    // eslint-disable-next-line test-flakiness/no-focus-check -- the cursor is set by an effect that has run by the time flush() returns; read synchronously.
    expect(document.activeElement).toBe(screen.getByTestId(step().trigger));
    expect(value('street')).toBe('Rua Sete');
  });

  it('goes to the trigger after "no postal code" from the inline panel', async () => {
    form(answering(two), false);
    await open();
    await act(async () => {
      fireEvent.click(screen.getByTestId(step().noPostalCode));
    });
    await flush();
    // eslint-disable-next-line test-flakiness/no-focus-check -- the cursor is set by an effect that has run by the time flush() returns; read synchronously.
    expect(document.activeElement).toBe(screen.getByTestId(step().trigger));
  });

  it('keeps the cursor in the inline step while it searches', async () => {
    const answer = deferred();
    form(vi.fn(() => answer.promise), false);
    await open();
    putCursorOn(input(step().search));
    await ask();
    expect(input(step().search).disabled).toBe(true);
    // eslint-disable-next-line test-flakiness/no-focus-check -- the cursor is set by an effect that has run by the time flush() returns; read synchronously.
    expect(document.activeElement).toBe(input(step().street));
  });
});

describe('the sheet scrim', () => {
  it('closes the sheet with a tap on the scrim, and nothing changes in the form', async () => {
    form(answering(two), true);
    await open();
    fireEvent.change(input(step().street), { target: { value: 'Rua Outra' } });
    await act(async () => {
      fireEvent.click(screen.getByTestId(`${PREFIX}-cep-search-sheet-click-catcher`));
    });
    await flush();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- waitFor hangs under vitest fake timers; the unmount is synchronous after flush().
    expect(screen.queryByTestId(step().step)).toBeNull();
    expect(value('street')).toBe('Rua Sete');
    expect(value('postal-code')).toBe('');
    expect(value('city')).toBe('São Paulo');
  });
});
