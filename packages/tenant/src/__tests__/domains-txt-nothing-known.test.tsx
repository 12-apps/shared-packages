// @vitest-environment jsdom
/**
 * A verify that learned nothing of the TXT record leaves a healthy domain's
 * check as it was (FUT-9778): the provider could not be asked (`unknown`), or
 * the host told nothing (null). Neither is a record not found.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Card, atNow, item, settlingHost } from './domains-txt-fixtures';

beforeEach(atNow);
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Verificar pressed on a healthy domain: the host gives its word before the write stops being busy, as an awaited `onSuccess` does. */
function verifiedWith(answer: Parameters<typeof settlingHost>[0]): void {
  const host = settlingHost(answer);
  const { rerender } = render(<Card run={host.run} domain={item()} />);
  fireEvent.click(screen.getByTestId('domain-verify'));
  rerender(<Card run={host.run} domain={item()} busy />);
  host.settle();
  rerender(<Card run={host.run} domain={item()} />);
}

const txtCheck = () => screen.getByTestId('domain-check-txt').textContent;

describe('a verify that learned nothing of the TXT record', () => {
  it('could not ask the provider: says so, and the check still reads found', () => {
    verifiedWith({ txt: 'unknown' });
    expect(screen.getByTestId('domain-verify-txt').dataset.answer).toBe('unknown');
    expect(txtCheck()).toContain('«txtFound»');
    expect(txtCheck()).not.toContain('«txtNotFound»');
  });

  it('told nothing by the host: no answer, and the row does not guess a missing record', () => {
    verifiedWith(null);
    expect(screen.queryAllByTestId('domain-verify-txt')).toHaveLength(0);
    expect(screen.queryAllByTestId('domain-verify-notfound')).toHaveLength(0);
    expect(txtCheck()).toContain('«txtFound»');
    expect(txtCheck()).not.toContain('«txtNotFound»');
  });
});
