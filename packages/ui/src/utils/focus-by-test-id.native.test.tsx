import { render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { focusByTestId } from './focus-by-test-id.native';
import * as utils from './index.native';

/** Native half: react-native-web writes `testID` to the page; a device has no page to look in. */
describe('focusByTestId (native)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is one of the utils', () => expect(utils.focusByTestId).toBe(focusByTestId));

  it('focuses a pressable by its testID under react-native-web', async () => {
    render(<Pressable testID="go" role="button" />);
    expect(focusByTestId('go')).toBe(true);
    await waitFor(() => expect(screen.getByTestId('go')).toHaveFocus());
  });

  it('lands on a View that is no control, and answers false for an id nothing draws', async () => {
    render(<View testID="card" />);
    expect(focusByTestId('card')).toBe(true);
    await waitFor(() => expect(screen.getByTestId('card')).toHaveFocus());
    expect(focusByTestId('gone')).toBe(false);
    await waitFor(() => expect(screen.getByTestId('card')).toHaveFocus());
  });

  it('gives a View that is no control a tabindex, and leaves a real control as it is', async () => {
    render(<><View testID="card" /><button type="button" data-testid="go" /></>);
    focusByTestId('card');
    expect(screen.getByTestId('card')).toHaveAttribute('tabindex', '-1');
    focusByTestId('go');
    await waitFor(() => expect(screen.getByTestId('go')).toHaveFocus());
    expect(screen.getByTestId('go')).not.toHaveAttribute('tabindex');
  });

  it('gives a disabled control no tabindex, and the focus stays', async () => {
    render(<button type="button" disabled data-testid="off" />);
    expect(focusByTestId('off')).toBe(true);
    await waitFor(() => expect(screen.getByTestId('off')).not.toHaveFocus());
    expect(screen.getByTestId('off')).not.toHaveAttribute('tabindex');
  });

  it('leaves an element that takes the focus by itself its own Tab stop', async () => {
    render(<View testID="scroller" />);
    const scroller = screen.getByTestId('scroller');
    // As Chrome does for a scroller, which jsdom does not: the focus lands with no `tabindex`.
    scroller.focus = () => {
      const own = scroller.hasAttribute('tabindex');
      if (!own) scroller.setAttribute('tabindex', '-1');
      HTMLElement.prototype.focus.call(scroller);
      if (!own) scroller.removeAttribute('tabindex');
    };
    expect(focusByTestId('scroller')).toBe(true);
    await waitFor(() => expect(scroller).toHaveFocus());
    expect(scroller).not.toHaveAttribute('tabindex');
  });

  it('reads an id with a quote or a backslash as it is', async () => {
    render(<Pressable testID={'a"b]\\c'} role="button" />);
    expect(focusByTestId('a"b]\\c')).toBe(true);
    await waitFor(() => expect(screen.getByRole('button')).toHaveFocus());
  });

  it('answers false on a device, where nothing is found by a test id', () => {
    vi.stubGlobal('document', undefined);
    expect(focusByTestId('go')).toBe(false);
  });
});
