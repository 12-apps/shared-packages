// @vitest-environment jsdom
/**
 * The step inside a host's modal (the first host draws the form in a Dialog)
 * and the trigger's word: Escape ends the panel and leaves the Dialog open,
 * and a host's whole word shows, whatever its length.
 */
import { Dialog, DialogContent } from '@12-apps/ui/feedback/Dialog';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { searchStepTestIds } from '../search-step';
import { PREFIX } from './harness';
import { DOOR, STAFF, STEP, StaffForm, flush, found, candidate } from './staff-harness';

const step = (): ReturnType<typeof searchStepTestIds> => searchStepTestIds(PREFIX);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
});
afterEach(() => {
  vi.useRealTimers();
});

const search = vi.fn(async () => found([candidate('01310100')]));

function inDialog(isPhone: boolean, onClose: () => void): void {
  render(
    <Dialog open onClose={onClose} title="Supplier">
      <DialogContent>
        <StaffForm initial={DOOR} search={search} streetSearch="onRequest" words={{ ...STAFF, ...STEP }} isPhone={isPhone} />
      </DialogContent>
    </Dialog>,
  );
}

async function openStep(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByTestId(step().trigger));
  });
  await flush();
}

describe.each([
  ['an inline panel', false],
  ['a bottom sheet', true],
])('the step as %s inside a host dialog', (_name, isPhone) => {
  it('Escape ends the step and leaves the host dialog open', async () => {
    const onClose = vi.fn();
    inDialog(isPhone, onClose);
    await openStep();
    expect(screen.getByTestId(step().step)).toBeTruthy();
    await act(async () => {
      fireEvent.keyDown(screen.getByTestId(step().street), { key: 'Escape' });
    });
    await flush();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- waitFor hangs under vitest fake timers; the unmount is synchronous after flush().
    expect(screen.queryByTestId(step().step)).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('the trigger word', () => {
  const WORD = 'I do not know the postal code of the customer';
  it('shows the whole word, on its own line under the field, never inside the input', () => {
    render(
      <StaffForm initial={DOOR} search={search} streetSearch="onRequest" words={{ ...STAFF, ...STEP, dontKnowPostalCode: WORD }} isPhone={false} />,
    );
    const trigger = screen.getByTestId(step().trigger);
    expect(trigger.textContent).toBe(WORD);
    expect(trigger.closest('.MuiInputBase-root')).toBeNull();
  });
});
