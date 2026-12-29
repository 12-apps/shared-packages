import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { BoxForm } from './index';
import { Button } from '../../form/Button';

const form = (): HTMLElement => screen.getByRole('form', { name: 'Sign in' });

describe('BoxForm onSend (web)', () => {
  it('runs for the form the browser sends, and keeps the page', () => {
    const onSend = vi.fn();
    render(<BoxForm aria-label="Sign in" onSend={onSend}><Button type="submit">Send</Button></BoxForm>);
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSend).toHaveBeenCalledTimes(1);
    const event = createEvent.submit(form());
    fireEvent(form(), event);
    expect(event.defaultPrevented).toBe(true);
    expect(onSend).toHaveBeenCalledTimes(2);
    expect(form()).not.toHaveAttribute('onsend');
  });

  it('comes after onSubmit, which may stop it', () => {
    const calls: string[] = [];
    const stops = { now: false };
    render(
      <BoxForm
        aria-label="Sign in"
        onSubmit={(event) => {
          calls.push('submit');
          if (stops.now) event.preventDefault();
        }}
        onSend={() => calls.push('send')}
      />,
    );
    fireEvent.submit(form());
    stops.now = true;
    fireEvent.submit(form());
    expect(calls).toEqual(['submit', 'send', 'submit']);
  });

  it('leaves the send to the browser without it', () => {
    render(<BoxForm aria-label="Sign in" />);
    const event = createEvent.submit(form());
    fireEvent(form(), event);
    expect(event.defaultPrevented).toBe(false);
  });
});
