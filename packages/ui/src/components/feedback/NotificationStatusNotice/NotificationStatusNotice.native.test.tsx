import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { NotificationStatusNotice } from './NotificationStatusNotice.native';
import { alertLook } from '../../data-display/Alert/Alert.look.native';
import { MESSAGE_BUTTON } from '../../data-display/Alert/Alert.metrics';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

/**
 * Rendered through react-native-web: `testID` is `data-testid`, a `Pressable`
 * button is a `<button>`, `role="list"`/`"listitem"` are `<ul>`/`<li>`, and a
 * plain style object lands inline. The stories cover the same states in the
 * native Storybook; this covers what they do not (the look's numbers, the
 * root's `style`, the dark theme, an empty step list).
 */
const STEPS: readonly [string, string, string] = ['Abra as configurações do site.', 'Toque em Notificações.', 'Escolha Permitir.'];

describe('NotificationStatusNotice (native)', () => {
  it('is a polite status that names its status, with nothing to press when nothing can change', async () => {
    render(
      <>
        <NotificationStatusNotice status="enabled" title="Notificações ligadas." description="A gente te avisa aqui." dataTestId="on" />
        <NotificationStatusNotice status="unavailable" title="Não dá para ligar aqui." dataTestId="off" />
      </>,
    );
    const on = screen.getByTestId('on');
    expect(on).toHaveAttribute('role', 'status');
    expect(on).toHaveAttribute('aria-live', 'polite');
    expect(on).toHaveAttribute('data-status', 'enabled');
    expect(on).toHaveTextContent('Notificações ligadas.');
    expect(on).toHaveTextContent('A gente te avisa aqui.');
    expect(screen.getByTestId('off')).toHaveAttribute('data-status', 'unavailable');
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
  });

  it('paints each status at the loudness the web gives it', () => {
    render(
      <>
        <NotificationStatusNotice status="enabled" title="a" dataTestId="enabled" />
        <NotificationStatusNotice status="disabled" title="b" enableLabel="Ligar" onEnable={vi.fn()} dataTestId="disabled" />
        <NotificationStatusNotice status="blocked" title="c" stepsToggleLabel="Ver" steps={STEPS} dataTestId="blocked" />
        <NotificationStatusNotice status="unavailable" title="d" dataTestId="unavailable" />
      </>,
    );
    const theme = createUiTheme();
    const surface = (variant: 'success' | 'warning' | 'info') =>
      alertLook(theme, { variant, color: undefined, glow: false, pulse: false }).root.backgroundColor;
    expect(screen.getByTestId('enabled').style.backgroundColor).toBe(toRgb(surface('success')));
    expect(screen.getByTestId('disabled').style.backgroundColor).toBe(toRgb(surface('warning')));
    expect(screen.getByTestId('blocked').style.backgroundColor).toBe(toRgb(surface('warning')));
    expect(screen.getByTestId('unavailable').style.backgroundColor).toBe(toRgb(surface('info')));
  });

  it('asks the host once per press, and not at all while a request is pending', () => {
    const onEnable = vi.fn();
    const { rerender } = render(
      <NotificationStatusNotice status="disabled" title="Desligadas." enableLabel="Ligar notificações" onEnable={onEnable} />,
    );
    const action = screen.getByTestId('notification-status-notice-enable');
    expect(action).toHaveTextContent('Ligar notificações');
    fireEvent.click(action);
    expect(onEnable).toHaveBeenCalledTimes(1);

    rerender(<NotificationStatusNotice status="disabled" title="Desligadas." enableLabel="Ligar notificações" onEnable={onEnable} pending />);
    const locked = screen.getByTestId('notification-status-notice-enable');
    expect(locked).toHaveAttribute('aria-disabled', 'true');
    expect(locked).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(locked);
    expect(onEnable).toHaveBeenCalledTimes(1);
  });

  it('edges the action in the status hue, as the web does a button inside an Alert', () => {
    render(<NotificationStatusNotice status="disabled" title="x" enableLabel="Ligar" onEnable={vi.fn()} />);
    const action = screen.getByTestId('notification-status-notice-enable');
    const theme = createUiTheme();
    const main = alertLook(theme, { variant: 'warning', color: undefined, glow: false, pulse: false }).palette.main;
    expect(action.style.borderTopWidth).toBe('1px');
    expect(action.style.borderTopColor).toBe(toRgb(alpha(main, MESSAGE_BUTTON.borderAlpha)));
    expect(action.style.marginTop).toBe(`${theme.spacing(MESSAGE_BUTTON.marginTopUnits)}px`);
    // Capped at the message's width, where a long label breaks into lines.
    expect(action.style.maxWidth).toBe('100%');
  });

  it('wraps a long action label onto more lines, as the web does, never cutting it', () => {
    render(
      <>
        <NotificationStatusNotice status="disabled" title="x" enableLabel="Ligar notificações neste aparelho" onEnable={vi.fn()} />
        <NotificationStatusNotice status="blocked" title="y" stepsToggleLabel="Ver como habilitar de novo neste aparelho" steps={STEPS} />
      </>,
    );
    for (const label of ['Ligar notificações neste aparelho', 'Ver como habilitar de novo neste aparelho']) {
      const text = screen.getByText(label);
      expect(text).not.toHaveStyle({ whiteSpace: 'nowrap' });
      expect(text).not.toHaveStyle({ textOverflow: 'ellipsis' });
      expect(text).toHaveStyle({ flexShrink: '1', minWidth: '0px' });
    }
  });

  it('keeps the steps behind a disclosure that says whether it is open, and lists them in order', async () => {
    render(<NotificationStatusNotice status="blocked" title="Bloqueadas." stepsToggleLabel="Habilitar novamente" steps={STEPS} />);
    const toggle = screen.getByTestId('notification-status-notice-steps-toggle');
    const list = screen.getByTestId('notification-status-notice-steps');

    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', list.id);
    expect(list).toBeInTheDocument();
    expect(list).toHaveStyle({ display: 'none' });

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(list).toBeVisible();
    expect(list.tagName).toBe('UL');
    expect(Array.from(list.querySelectorAll('li'), (item) => item.textContent)).toEqual(STEPS);
    // The numbers are drawn beside each item, hidden from assistive tech.
    expect(list).toHaveTextContent('1.');
    expect(list).toHaveTextContent('3.');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() => expect(list).not.toBeVisible());
  });

  it('starts open when asked, and draws an empty list for no steps', () => {
    render(
      <>
        <NotificationStatusNotice status="blocked" title="a" stepsToggleLabel="Ver" steps={STEPS} defaultStepsOpen dataTestId="open" />
        <NotificationStatusNotice status="blocked" title="b" stepsToggleLabel="Ver" steps={[]} defaultStepsOpen dataTestId="none" />
      </>,
    );
    expect(screen.getByTestId('open-steps-toggle')).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('open-steps')).toBeVisible();
    expect(screen.getByTestId('none-steps').querySelectorAll('li')).toHaveLength(0);
  });

  it('sets the steps in the status ink, in the dark theme too, and takes a root style', () => {
    const dark = createUiTheme({ mode: 'dark' });
    render(
      <UiProvider theme={dark}>
        <NotificationStatusNotice
          status="blocked"
          title="a"
          stepsToggleLabel="Ver"
          steps={STEPS}
          defaultStepsOpen
          style={{ marginTop: 12 }}
        />
      </UiProvider>,
    );
    const ink = alertLook(dark, { variant: 'warning', color: undefined, glow: false, pulse: false }).ink;
    const step = screen.getByText(STEPS[0]);
    expect(step.style.color).toBe(toRgb(ink));
    expect(step.style.fontSize).toBe('14px');
    expect(screen.getByTestId('notification-status-notice').style.marginTop).toBe('12px');
  });
});

/** jsdom reports colours as `rgb()`/`rgba()`; the look computes hex or rgba. */
function toRgb(color: unknown): string {
  const probe = document.createElement('div');
  probe.style.color = String(color);
  return probe.style.color;
}
