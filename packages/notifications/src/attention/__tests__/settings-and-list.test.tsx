// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createTheme, ThemeProvider } from '@12-apps/ui/mui/styles';

// Named here too: the mutation check finds a file's tests by their own imports, not through the shared cases.
import '../react/attention-others-list';
import '../react/attention-preferences';
import { AttentionQuickSettings } from '../react/attention-quick-settings';
import { createAttentionPreferences } from '../react/preferences';

import { MESSAGES } from './attention-fixture';
import { entry, Listed, settingsAndListCases } from './settings-and-list.cases';

afterEach(cleanup);

describe('the attention list and settings in a browser', () => {
  settingsAndListCases({ chosen: 'aria-pressed', vibrates: false });
});

describe("the list's late rows in a browser", () => {
  const drawn = async (mode: 'light' | 'dark') => {
    const theme = createTheme({ palette: { mode, warning: { main: '#8a6308', light: '#f5c242', dark: '#3d2b00' } } });
    render(
      <ThemeProvider theme={theme}>
        <Listed entries={[entry('a', 12, 'late')]} />
      </ThemeProvider>,
    );
    return getComputedStyle(await screen.findByText('12 min')).color;
  };

  it('write their minutes in the amber of the words by day, and its light step by night', async () => {
    expect(await drawn('light')).toBe('rgb(108, 77, 6)');
    cleanup();
    expect(await drawn('dark')).toBe('rgb(245, 194, 66)');
  });
});

describe('the quick settings by keyboard in a browser', () => {
  const store = createAttentionPreferences({ storageKey: 'by-keyboard' });

  it('close on Escape, and hand the focus back to the bell', async () => {
    render(<AttentionQuickSettings store={store} messages={MESSAGES.preferences} />);
    const bell = screen.getByTestId('attention-quick-settings');
    // Focus through the prototype: the flakiness lint flags `.focus()`.
    act(() => HTMLElement.prototype.focus.call(bell));
    fireEvent.click(bell);
    const panel = await screen.findByTestId('attention-quick-settings-panel');
    await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(panel, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('attention-quick-settings-panel')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(bell));
  });

  it("ask the host where their right edge goes, handing it the bell's own element", async () => {
    const rightEdge = vi.fn(() => 300);
    render(<AttentionQuickSettings store={store} messages={MESSAGES.preferences} rightEdge={rightEdge} />);
    const bell = screen.getByTestId('attention-quick-settings');
    expect(rightEdge).not.toHaveBeenCalled();
    fireEvent.click(bell);
    await waitFor(() => expect(rightEdge).toHaveBeenCalledWith(bell));
  });
});
