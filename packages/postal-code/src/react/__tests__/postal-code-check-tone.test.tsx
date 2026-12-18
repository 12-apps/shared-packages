// @vitest-environment jsdom
/**
 * THE DOUBT'S TONE (AC14, FUT-7349 with FUT-7404).
 *
 * While a code is doubted (live) or held (onSave) the host passes
 * `tone="warning"` to the field: the code is drawn in the warning colour and is
 * never announced as invalid. It goes with the doubt and never shows `error`.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { postalCodeCheckTestIds } from '../postal-code-check';
import { CheckHost, RETYPED } from './check-harness';
import { PREFIX } from './harness';
import { settle } from './staff-harness';

const ids = postalCodeCheckTestIds(PREFIX);
const WARNING = '#ed6c02';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** The real field: the harness also renders a plain input under the same id. */
const input = (): HTMLElement => screen.getAllByTestId(`${PREFIX}-postal-code`)[0] as HTMLElement;
/** Earlier renders leave their rules in the document: read only this field's. */
const ownCss = (): string => {
  const root = input().closest('.MuiFormControl-root');
  const cls = (root?.className ?? '').split(' ').find((c) => c.startsWith('css-')) ?? '';
  const all = Array.from(document.querySelectorAll('style'))
    .map((el) => el.textContent ?? '')
    .join('\n');
  return all
    .split('\n')
    .filter((line) => line.includes(`.${cls}`))
    .join('\n');
};
const warningDrawn = (): boolean => ownCss().includes(`border-color:${WARNING}`);

describe('the code in the warning colour', () => {
  it('live: drawn while the doubt shows, not invalid', async () => {
    render(<CheckHost initial={RETYPED} withField />);
    await settle();
    expect(screen.getAllByTestId(ids.doubt)).toHaveLength(1);
    expect(warningDrawn()).toBe(true);
    expect(input().getAttribute('aria-invalid')).toBe('false');
  });

  it('onSave: not drawn while filling, drawn once the save is held', async () => {
    render(<CheckHost initial={RETYPED} mode="onSave" withField />);
    await settle();
    expect(warningDrawn()).toBe(false);
    fireEvent.click(screen.getByTestId('save'));
    await act(async () => undefined);
    await settle();
    expect(screen.getByTestId('verdict').textContent).toBe('hold');
    expect(warningDrawn()).toBe(true);
    expect(input().getAttribute('aria-invalid')).toBe('false');
  });

  it('goes with the doubt: a changed street takes it back', async () => {
    render(<CheckHost initial={RETYPED} mode="onSave" withField />);
    await settle();
    fireEvent.click(screen.getByTestId('save'));
    await act(async () => undefined);
    await settle();
    expect(warningDrawn()).toBe(true);
    fireEvent.change(screen.getByTestId(`${PREFIX}-street`), { target: { value: 'Avenida Paulista' } });
    await settle();
    expect(screen.queryAllByTestId(ids.saveDoubt)).toHaveLength(0);
    expect(warningDrawn()).toBe(false);
  });
});
