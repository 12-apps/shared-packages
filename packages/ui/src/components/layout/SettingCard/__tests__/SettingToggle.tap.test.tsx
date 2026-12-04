/**
 * `SettingToggle` — a row tap after a double-click (FUT-6181, N1).
 *
 * A double-click on the summary selects a word. With the row deciding "the
 * person is selecting" from whether any selection touched it, the NEXT single
 * tap on that word was swallowed: the selection was still there when its click
 * arrived, so the row flipped nothing. And the double-click's own second click,
 * refused for the same reason, never moved focus back to the switch.
 *
 * What a press did is the question, not what the page holds: a press that
 * left the selection as it found it is a tap, whatever was selected before
 * it; a press that changed it and left words selected is a drag-select, and
 * stays one, however close to its start it ended.
 *
 * jsdom draws no selection of its own on a double-click and never moves focus
 * on mousedown, so each test sets the selection and the focus a browser would
 * leave, then fires the events the browser fires, in its order.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { EN_US_SETTING_SWITCH_COPY as COPY } from '../../../../en-US';
import { ThemeProvider, createTheme } from '../../../../mui/styles';
import { SettingToggle } from '../SettingToggle';

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  cleanup();
});

function renderToggle() {
  const onChange = vi.fn();
  render(
    <ThemeProvider theme={createTheme()}>
      <SettingToggle
        title="Email alerts"
        summary="A message for every new sign-in"
        copy={COPY}
        dataTestId="toggle"
        checked={false}
        onChange={onChange}
      />
    </ThemeProvider>,
  );
  return onChange;
}

const summary = () => screen.getByTestId('toggle-summary');
const input = () => screen.getByTestId('toggle-switch') as HTMLInputElement;

async function settle(): Promise<void> {
  await act(async () => undefined);
}

/** What a double-click leaves on the page: one word of the summary selected. */
function selectAWord(): void {
  const text = summary().firstChild as Node;
  const range = document.createRange();
  range.setStart(text, 2);
  range.setEnd(text, 9);
  window.getSelection()?.removeAllRanges();
  window.getSelection()?.addRange(range);
}

/** One press of the mouse on `element`: down, up and click at `at`, the `detail`-th click in a row. */
function press(element: Element, { at = [40, 10], to = at, detail = 1 }: { at?: number[]; to?: number[]; detail?: number } = {}) {
  const [x, y] = at;
  const [toX, toY] = to;
  fireEvent.mouseDown(element, { clientX: x, clientY: y, detail, button: 0 });
  fireEvent.mouseUp(element, { clientX: toX, clientY: toY, detail, button: 0 });
  fireEvent.click(element, { clientX: toX, clientY: toY, detail, button: 0 });
}

describe('SettingToggle row tap after a double-click (FUT-6181 N1)', () => {
  it('flips on a tap on a word a double-click left selected', async () => {
    const onChange = renderToggle();
    selectAWord();

    press(summary());
    await settle();

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('flips once for a double-click, and leaves focus on the switch', async () => {
    const onChange = renderToggle();

    press(summary(), { detail: 1 });
    await settle();
    // The second press: the browser selects the word on its mousedown and moves
    // focus off the switch (to the body). jsdom does neither, so set both.
    await act(async () => {
      await input().blur();
    });
    selectAWord();
    press(summary(), { detail: 2 });
    await settle();

    expect(onChange).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(input()).toHaveFocus());
  });

  it('flips once more on the next single tap after a double-click', async () => {
    const onChange = renderToggle();

    press(summary(), { detail: 1 });
    await settle();
    selectAWord();
    press(summary(), { detail: 2 });
    await settle();
    press(summary(), { detail: 1 });
    await settle();

    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('flips on a tap on the empty row while a word elsewhere in it is still selected', async () => {
    const onChange = renderToggle();
    selectAWord();

    press(screen.getByTestId('toggle'));
    await settle();

    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('does not flip at the end of a drag that selected words of the row', async () => {
    const onChange = renderToggle();

    fireEvent.mouseDown(summary(), { clientX: 10, clientY: 10, detail: 1, button: 0 });
    selectAWord();
    fireEvent.mouseUp(summary(), { clientX: 90, clientY: 10, detail: 1, button: 0 });
    fireEvent.click(summary(), { clientX: 90, clientY: 10, detail: 1, button: 0 });
    await settle();

    expect(onChange).not.toHaveBeenCalled();
    expect(window.getSelection()?.isCollapsed).toBe(false);
  });

  it.each([
    ['out and back, ending where it went down', [10, 10], [12, 10]],
    ['over one letter', [10, 10], [16, 10]],
  ])('does not flip at the end of a short drag that selected words: %s', async (_name, at, to) => {
    const onChange = renderToggle();

    fireEvent.mouseDown(summary(), { clientX: at[0], clientY: at[1], detail: 1, button: 0 });
    selectAWord();
    fireEvent.mouseUp(summary(), { clientX: to[0], clientY: to[1], detail: 1, button: 0 });
    fireEvent.click(summary(), { clientX: to[0], clientY: to[1], detail: 1, button: 0 });
    await settle();

    expect(onChange).not.toHaveBeenCalled();
  });

  it('flips on a press that wobbled a few pixels and selected nothing', async () => {
    const onChange = renderToggle();

    press(summary(), { at: [40, 10], to: [46, 12] });
    await settle();

    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe('SettingToggle two quick clicks that select nothing (FUT-6181 N1)', () => {
  it('flips twice for two clicks in a row on the empty row', async () => {
    const onChange = renderToggle();

    press(screen.getByTestId('toggle'), { detail: 1 });
    await settle();
    press(screen.getByTestId('toggle'), { detail: 2 });
    await settle();

    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
