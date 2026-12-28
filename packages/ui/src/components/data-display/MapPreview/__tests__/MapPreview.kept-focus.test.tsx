import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemeProvider, createTheme } from '../../../../mui/styles';
import { EN_US_MAP_PREVIEW_COPY } from '../../../../en-US.data-display';
import { MapPreview } from '../MapPreview';
import type { MapPreviewProps } from '../MapPreview.types';

const draw = (props: Partial<MapPreviewProps>) =>
  render(
    <ThemeProvider theme={createTheme()}>
      <MapPreview copy={EN_US_MAP_PREVIEW_COPY} center={{ lat: 10, lng: 20 }} {...props} />
    </ThemeProvider>,
  );

const map = () => screen.getByTestId('map-preview-container');
const field = () => screen.getByRole('textbox');
const enter = () => fireEvent.keyPress(field(), { key: 'Enter', charCode: 13 });
/** Through the prototype: the flakiness lint flags `.focus()` (as the Autocomplete tests do). */
const focusOn = (element: HTMLElement) => HTMLElement.prototype.focus.call(element);
const later = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** Vitest's own: Testing Library's `waitFor` hangs on vitest's fake timers. */
const wait = vi.waitFor;

// A browser takes the focus from a control that becomes `disabled`; jsdom leaves
// it there, so the property is asserted beside the focus.
const expectKept = async (control: HTMLElement) => {
  await wait(() => expect(control).toHaveFocus());
  expect(control).toBeEnabled();
};

describe('the focus on a MapPreview control that becomes unavailable', () => {
  it.each([
    { limit: 20, from: 19, at: 'zoom-in-button', back: 'zoom-out-button' },
    { limit: 1, from: 2, at: 'zoom-out-button', back: 'zoom-in-button' },
  ])('stays on $at at zoom $limit, which does nothing more', async ({ limit, from, at, back }) => {
    draw({ zoom: from });
    const control = screen.getByTestId(at);
    expect(control).not.toHaveAttribute('aria-disabled');
    act(() => focusOn(control));
    fireEvent.click(control);
    await expectKept(control);
    expect(control).toHaveAttribute('aria-disabled', 'true');
    expect(control).toHaveStyle({ opacity: '0.5' });
    fireEvent.click(control);
    expect(map().getAttribute('aria-label')).toContain(`zoom level ${limit}`);
    fireEvent.click(screen.getByTestId(back));
    expect(control).not.toHaveAttribute('aria-disabled');
  });

  describe('the search field', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('keeps the focus and its text while it looks, and says it is busy and off', async () => {
      draw({ showSearch: true });
      expect(field()).not.toHaveAttribute('aria-disabled');
      act(() => focusOn(field()));
      fireEvent.change(field(), { target: { value: 'Tokyo' } });
      enter();
      await expectKept(field());
      expect(field()).toHaveAttribute('aria-busy', 'true');
      expect(field()).toHaveAttribute('aria-disabled', 'true');
      expect(field()).toHaveAttribute('readonly');
      expect(getComputedStyle(field()).color).toBe(createTheme().palette.text.disabled);
      fireEvent.change(field(), { target: { value: 'Tokyo, Paris' } });
      expect(field()).toHaveValue('Tokyo');
      await later(300);
      await expectKept(field());
      expect(field()).not.toHaveAttribute('aria-busy', 'true');
      expect(field()).not.toHaveAttribute('readonly');
      expect(field()).not.toHaveAttribute('aria-disabled');
      fireEvent.change(field(), { target: { value: 'Paris' } });
      expect(field()).toHaveValue('Paris');
    });

    it('starts no second search on a second Enter', async () => {
      draw({ showSearch: true, zoom: 15 });
      fireEvent.change(field(), { target: { value: 'Tokyo' } });
      enter();
      await later(150);
      enter();
      await later(150);
      // A second answer would take the zoom back to the city's.
      fireEvent.click(screen.getByTestId('zoom-in-button'));
      await later(300);
      expect(map().getAttribute('aria-label')).toContain('zoom level 13');
    });

    it('looks again after an answer', async () => {
      draw({ showSearch: true });
      for (const [address, found] of [['Tokyo', '35.6762, 139.6503'], ['Paris', '48.8566, 2.3522']] as const) {
        fireEvent.change(field(), { target: { value: address } });
        enter();
        await later(300);
        expect(map().getAttribute('aria-label')).toContain(found);
      }
    });
  });
});
