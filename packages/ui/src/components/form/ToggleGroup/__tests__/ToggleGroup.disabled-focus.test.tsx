import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React, { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { ToggleGroup } from '../ToggleGroup';
import type { ToggleOption } from '../ToggleGroup.base';
import { coloursOf } from '../ToggleGroup.colours';
import { segmentPart } from '../ToggleGroup.metrics';
import { segmentedSx } from '../ToggleGroup.segmented';
import { contrastRange } from './off-pairs';

const PART = '& .MuiToggleButtonGroup-grouped.MuiToggleButtonGroup-grouped.MuiToggleButtonGroup-grouped';

/**
 * A disabled part keeps a legible disabled ink, and the focus is never dropped to the page when
 * the part the person picked comes back disabled (FUT-6799).
 */

const theme = createTheme();
const USES: ToggleOption[] = [
  { value: 'market', label: 'Mercado' },
  { value: 'waiter', label: 'Garçom' },
  { value: 'delivery', label: 'Entrega' },
];

function draw(node: React.ReactElement) {
  return render(<ThemeProvider theme={theme}>{node}</ThemeProvider>);
}

/** A screen whose pick is refused: the value goes back, and the option comes back disabled. */
function Refusing({ disabledWhole = false }: { disabledWhole?: boolean }) {
  const [value, setValue] = useState('market');
  const [off, setOff] = useState<string | null>(null);
  return (
    <ToggleGroup
      variant="exclusive"
      look="segmented"
      dataTestId="use"
      disabled={disabledWhole}
      value={value}
      options={USES.map((option) => ({ ...option, disabled: option.value === off }))}
      onChange={(_event, next: string | null) => {
        if (next === null) return;
        setValue(next);
        // The refusal and the re-read land after the pick.
        setTimeout(() => {
          setValue('market');
          setOff(next);
        }, 0);
      }}
    />
  );
}

/** A screen that accepts the pick; a later state from elsewhere turns `waiter` off. */
function Accepting() {
  const [value, setValue] = useState('market');
  const [off, setOff] = useState(false);
  return (
    <>
      <ToggleGroup
        variant="exclusive"
        look="segmented"
        dataTestId="use"
        value={value}
        options={USES.map((option) => ({ ...option, disabled: off && option.value === 'waiter' }))}
        onChange={(_event, next: string | null) => next && setValue(next)}
      />
      <button type="button" data-testid="realtime" onClick={() => setOff(true)}>
        Plan change
      </button>
    </>
  );
}

/** Focus through the prototype inside `act`: the flakiness lint flags `.focus()` (as SectionNav's tests do). */
async function focusOn(element: HTMLElement): Promise<void> {
  await act(async () => {
    HTMLElement.prototype.focus.call(element);
  });
}

describe('ToggleGroup, a disabled part', () => {
  it('greys a surface part, and keeps the chosen one on the disabled grey, both in the disabled ink', () => {
    // The look's rules, as the group's sx carries them (jsdom does not rank selectors, so it is read here, not computed).
    const sx = segmentedSx(theme, 'segmented', 'surface', segmentPart('segmented', 'surface', undefined, undefined, undefined), coloursOf(theme, { look: 'segmented' }), true);
    const rule = (suffix: string) => sx[`${PART}${suffix}`] as Record<string, string>;
    for (const [suffix, ground] of [['.Mui-disabled', theme.palette.background.paper], ['.Mui-selected.Mui-disabled', theme.palette.action.disabledBackground]] as const) {
      const { backgroundColor, color } = rule(suffix);
      expect(backgroundColor).toBe(ground);
      contrastRange(color!, ground, theme.palette.background.paper);
    }
  });

  it('hands the focus to the chosen part when the picked one comes back disabled', async () => {
    draw(<Refusing />);
    const waiter = screen.getByTestId('use-item-waiter');
    await focusOn(waiter);
    await waitFor(() => expect(waiter).toHaveFocus());
    fireEvent.click(waiter);

    await waitFor(() => expect(waiter).toBeDisabled());
    await waitFor(() => expect(screen.getByTestId('use-item-market')).toHaveFocus());
  });

  it('forgets the pick once the person moves the focus elsewhere', async () => {
    draw(
      <>
        <Refusing />
        <button type="button" data-testid="elsewhere">Outro</button>
      </>,
    );
    const waiter = screen.getByTestId('use-item-waiter');
    await focusOn(waiter);
    await waitFor(() => expect(waiter).toHaveFocus());
    fireEvent.click(waiter);
    const elsewhere = screen.getByTestId('elsewhere');
    await focusOn(elsewhere);
    await waitFor(() => expect(elsewhere).toHaveFocus());

    await waitFor(() => expect(waiter).toBeDisabled());
    await waitFor(() => expect(elsewhere).toHaveFocus());
  });

  it('leaves the focus alone when a pick made without focus is turned off later from elsewhere', async () => {
    // A click that does not focus the button (Safari, Firefox on macOS, iOS): nothing is in the group to keep.
    draw(<Accepting />);
    const waiter = screen.getByTestId('use-item-waiter');
    fireEvent.click(waiter);
    await waitFor(() => expect(waiter).toHaveAttribute('aria-pressed', 'true'));
    await waitFor(() => expect(document.body).toHaveFocus());

    fireEvent.click(screen.getByTestId('realtime'));

    await waitFor(() => expect(waiter).toBeDisabled());
    await waitFor(() => expect(document.body).toHaveFocus());
  });
});
