import { render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { focusByTestId } from './focus-by-test-id';
import * as utils from './index';

/** Moves the focus to the element a test id names, and says whether it did (FUT-7261). */
describe('focusByTestId (web)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is one of the utils', () => expect(utils.focusByTestId).toBe(focusByTestId));

  it('focuses the control and answers true', async () => {
    render(<><button type="button">outro</button><button type="button" data-testid="go">ir</button></>);
    expect(focusByTestId('go')).toBe(true);
    await waitFor(() => expect(screen.getByTestId('go')).toHaveFocus());
    expect(screen.getByTestId('go')).not.toHaveAttribute('tabindex');
  });

  it('answers false for an id nothing draws, and leaves the focus where it is', async () => {
    render(<button type="button" data-testid="here">aqui</button>);
    focusByTestId('here');
    expect(focusByTestId('gone')).toBe(false);
    await waitFor(() => expect(screen.getByTestId('here')).toHaveFocus());
  });

  it('reads an id with a quote or a bracket as it is', async () => {
    render(<button type="button" data-testid={'a"b]\\c'}>x</button>);
    expect(focusByTestId('a"b]\\c')).toBe(true);
    await waitFor(() => expect(screen.getByText('x')).toHaveFocus());
  });

  it('reads it the same where the browser has no CSS.escape', () => {
    vi.stubGlobal('CSS', undefined);
    render(<button type="button" data-testid={'a"b]\\c'}>x</button>);
    expect(focusByTestId('a"b]\\c')).toBe(true);
  });

  it('takes the first of two', async () => {
    render(<><button type="button" data-testid="two">um</button><button type="button" data-testid="two">dois</button></>);
    focusByTestId('two');
    await waitFor(() => expect(screen.getByText('um')).toHaveFocus());
  });

  it('lands on an element that is no control, out of the Tab order', async () => {
    render(<div data-testid="card">cartão</div>);
    expect(focusByTestId('card')).toBe(true);
    await waitFor(() => expect(screen.getByTestId('card')).toHaveFocus());
    expect(screen.getByTestId('card')).toHaveAttribute('tabindex', '-1');
  });

  it('answers true for a drawn control that takes no focus, and the focus stays', async () => {
    render(<button type="button" disabled data-testid="off">x</button>);
    expect(focusByTestId('off')).toBe(true);
    await waitFor(() => expect(screen.getByTestId('off')).not.toHaveFocus());
    expect(screen.getByTestId('off')).not.toHaveAttribute('tabindex');
  });

  it('answers false with no page to look in', () => {
    vi.stubGlobal('document', undefined);
    expect(focusByTestId('go')).toBe(false);
  });
});
